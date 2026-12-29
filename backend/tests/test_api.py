import json

import pytest
from fastapi.testclient import TestClient

from app import seed
from app.api import ratelimit
from app.api.dashboard import mask
from app.main import app

SESSION = "11111111-2222-3333-4444-555555555555"


@pytest.fixture()
def client(db):
    seed._ready_on = None
    with TestClient(app) as c:
        yield c


def send(client, message, session=SESSION, **action):
    r = client.post("/api/chat", json={"session_id": session, "message": message, "action": action or None})
    assert r.status_code == 200, r.text
    events = [json.loads(line[6:]) for line in r.text.splitlines() if line.startswith("data: ")]
    assert events[-1]["type"] == "final", events
    return events


def book(client, session=SESSION):
    slots = send(client, "Book a teeth cleaning tomorrow", session)[-1]["cards"][0]["slots"]
    send(client, "this one", session, type="pick", slot_id=slots[0]["id"])
    send(client, "Sami Demo, 20 123 456", session)
    return send(client, "Confirm", session, type="confirm")[-1]["cards"][0]


def test_book_then_visible_in_the_dashboard(client):
    before = client.get("/api/dashboard", headers={"X-Session-Id": SESSION}).json()
    card = book(client)
    after = client.get("/api/dashboard", headers={"X-Session-Id": SESSION}).json()
    [mine] = [a for a in after["appointments"] if a["mine"]]
    assert mine["id"] == card["appointment_id"] and mine["patient"] == "Sami Demo"
    assert after["version"] != before["version"] and after["stats"]["web"] == before["stats"]["web"] + 1
    other = client.get("/api/dashboard", headers={"X-Session-Id": "x" * 20}).text
    assert "Sami" not in other and card["appointment_id"] not in other and "20123456" not in other


def test_events_show_the_tool_calls(client):
    events = send(client, "Book a teeth cleaning tomorrow")
    assert [e["type"] for e in events][0] == "tool" and events[0]["name"] == "find_slots" and "token" in {e["type"] for e in events}


def test_calendar_file(client):
    card = book(client)
    r = client.get(f"/api/appointments/{card['appointment_id']}.ics")
    assert r.headers["content-type"].startswith("text/calendar")
    assert "DTSTART:20270105T" in r.text and "Sami" not in r.text
    assert client.get("/api/appointments/MW-NOPE.ics").status_code == 404


@pytest.mark.parametrize("body", [
    {"session_id": SESSION, "message": "x" * 601}, {"session_id": SESSION, "message": "   "}, {"session_id": "../etc", "message": "hi"},
    {"session_id": SESSION, "message": "hi", "action": {"type": "drop_table"}}, {"message": "hi"},
])
def test_bad_requests(client, body):
    assert client.post("/api/chat", json=body).status_code == 422


def test_rate_limit(client, monkeypatch):
    monkeypatch.setattr(ratelimit, "CHAT_LIMIT", 2)
    send(client, "hello")
    send(client, "hello")
    r = client.post("/api/chat", json={"session_id": SESSION, "message": "hello"})
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_reset_needs_the_secret_and_wipes(client):
    book(client)
    assert client.get("/api/cron/reset").status_code == 401
    assert client.get("/api/cron/reset", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/api/cron/reset", headers={"Authorization": "Bearer test-cron"}).json() == {"reset": True}
    assert not any(a["mine"] for a in client.get("/api/dashboard", headers={"X-Session-Id": SESSION}).json()["appointments"])


def test_a_new_day_starts_with_a_fresh_agenda(client, monkeypatch):
    book(client)
    monkeypatch.setenv("MAWID_NOW", "2027-01-05T08:00:00")
    data = client.get("/api/dashboard", headers={"X-Session-Id": SESSION}).json()
    assert data["today"] == "2027-01-05" and not any(a["mine"] for a in data["appointments"])


def test_logs_hold_no_personal_data(client, caplog):
    caplog.set_level("INFO")
    card = book(client)
    client.get(f"/api/appointments/{card['appointment_id']}.ics")
    logs = " ".join(r.getMessage() for r in caplog.records if r.name.startswith("mawid"))  # not the test client's own log
    assert "route=/api/chat" in logs
    for secret in ("Sami", "20123456", "20 123 456", card["appointment_id"], SESSION):
        assert secret not in logs


def test_failure_inside_the_stream_is_reported(client, monkeypatch):
    monkeypatch.setattr("app.api.routes.run_turn", lambda *a: (_ for _ in ()).throw(RuntimeError("boom")))
    r = client.post("/api/chat", json={"session_id": SESSION, "message": "hello"})
    assert '"type": "error"' in r.text and "boom" not in r.text


def test_mask():
    assert mask("Sami Ben Demo") == "S••• B••• D•••"
