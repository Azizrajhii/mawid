import hashlib
import hmac
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import config, seed
from app.api import ratelimit
from app.channels import whatsapp
from app.db import Appointment
from app.main import app

SENDER = "21655000111"


@pytest.fixture()
def sent(monkeypatch):
    """Everything posted to the Graph API, without the network."""
    posts: list[dict] = []
    monkeypatch.setattr(whatsapp, "_post", lambda payload: posts.append(payload) or True)
    return posts


@pytest.fixture()
def client(db):
    seed._ready_on = None
    with TestClient(app) as c:
        yield c


def payload(text="hello", message_id="wamid.1", kind="text", number="test-phone_number_id"):
    message = {"from": SENDER, "id": message_id, "timestamp": "1767600000", "type": kind, kind: {"body": text} if kind == "text" else {"id": "media-1"}}
    value = {"messaging_product": "whatsapp", "metadata": {"display_phone_number": "15550001111", "phone_number_id": number}, "contacts": [{"profile": {"name": "Sami"}, "wa_id": SENDER}], "messages": [message]}
    return {"object": "whatsapp_business_account", "entry": [{"id": "1", "changes": [{"field": "messages", "value": value}]}]}


def post(client, body, secret=None, signature=None):
    raw = json.dumps(body).encode()
    signature = signature if signature is not None else "sha256=" + hmac.new((secret or config.WHATSAPP_APP_SECRET).encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/webhooks/whatsapp", content=raw, headers={"X-Hub-Signature-256": signature, "Content-Type": "application/json"})


def test_verification(client):
    params = {"hub.mode": "subscribe", "hub.challenge": "12345", "hub.verify_token": "test-verify_token"}
    r = client.get("/webhooks/whatsapp", params=params)
    assert r.status_code == 200 and r.text == "12345"
    assert client.get("/webhooks/whatsapp", params={**params, "hub.verify_token": "wrong"}).status_code == 403


def test_signature_is_required(client, sent):
    assert post(client, payload(), secret="wrong").status_code == 401
    assert post(client, payload(), signature="").status_code == 401
    assert post(client, payload(), signature="nonsense").status_code == 401
    assert sent == []


def test_disabled_without_all_the_settings(client, monkeypatch):
    monkeypatch.setattr(config, "WHATSAPP_APP_SECRET", "")
    assert post(client, payload(), secret="x").status_code == 404
    assert client.get("/webhooks/whatsapp").status_code == 404


def test_books_on_whatsapp_and_shows_in_the_dashboard(client, sent, db):
    for i, text in enumerate(("Bonjour, un détartrage demain svp", "1", "Sami Demo", "oui")):
        assert post(client, payload(text, f"wamid.{i}")).status_code == 200
    texts = [p["text"]["body"] for p in sent if p.get("type") == "text"]
    assert len(texts) == 4 and all(p["to"] == SENDER for p in sent if p.get("type") == "text")
    assert "*1.*" in texts[0] and "*oui* ou *non*" in texts[2] and "réservé" in texts[3]
    [a] = db.scalars(select(Appointment).where(Appointment.session_id == f"wa:+{SENDER}"))
    assert a.phone == f"+{SENDER}" and a.channel == "whatsapp"
    assert sent[0] == {"status": "read", "message_id": "wamid.0", "typing_indicator": {"type": "text"}}


def test_the_same_message_is_answered_once(client, sent):
    post(client, payload())
    post(client, payload())
    assert len([p for p in sent if p.get("type") == "text"]) == 1


def test_media_is_refused_politely_and_receipts_are_ignored(client, sent):
    post(client, payload(kind="image"))
    assert "texte" in sent[-1]["text"]["body"]
    before = len(sent)
    post(client, payload(kind="reaction", message_id="wamid.2"))
    post(client, payload(message_id="wamid.3", number="another-number"))
    post(client, {"entry": [{"changes": [{"value": {"metadata": {"phone_number_id": "test-phone_number_id"}, "statuses": [{"status": "read"}]}}]}]})
    assert len(sent) == before


def test_rate_limit_per_number(client, sent, monkeypatch):
    monkeypatch.setattr(whatsapp, "WHATSAPP_LIMIT", 2)
    for i in range(4):
        post(client, payload(message_id=f"wamid.{i}"))
    assert len([p for p in sent if p.get("type") == "text"]) == 2
    assert ratelimit.WHATSAPP_LIMIT > 2


def test_sending_never_raises(monkeypatch):
    def boom(*args, **kwargs):
        raise whatsapp.httpx.ConnectError("down")
    monkeypatch.setattr(whatsapp.httpx, "post", boom)
    assert whatsapp.send_text("+21655000111", "hi") is False
