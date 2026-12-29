"""WhatsApp Cloud API: signature check, message parsing, plain-text rendering of the agent's cards, and sending."""
import hashlib
import hmac
import logging
from collections.abc import Iterator
from dataclasses import dataclass

import httpx
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock, config
from app.agent.core import run_turn
from app.agent.tools import normalize_phone
from app.api.ratelimit import WHATSAPP_LIMIT, WHATSAPP_WINDOW_S, allow
from app.db import Conversation, WhatsAppEvent
from app.llm import get_llm

log = logging.getLogger("mawid.whatsapp")
GRAPH_URL = "https://graph.facebook.com/v25.0"
MEDIA = {"image", "audio", "video", "document", "sticker", "location", "contacts"}

_HINTS = {
    "pick": {"fr": "Répondez avec le numéro de votre choix.", "en": "Reply with the number you prefer.", "ar": "أجب برقم الموعد الذي يناسبك.", "derja": "Ejewbni b noumrou el blasa elli t7ebha."},
    "confirm": {"fr": "Répondez *oui* ou *non*.", "en": "Reply *yes* or *no*.", "ar": "أجب بـ *نعم* أو *لا*.", "derja": "Jeweb *ey* wela *la*."},
    "media": {
        "fr": "Je ne lis que les messages texte. Pouvez-vous l'écrire ?", "en": "I can only read text messages. Could you type it?",
        "ar": "يمكنني قراءة الرسائل النصية فقط. هل يمكنك كتابتها؟", "derja": "Na9ra ken les messages texte. Tnajem tektebha?",
    },
}


@dataclass(frozen=True)
class Incoming:
    id: str
    sender: str
    kind: str
    text: str


def enabled() -> bool:
    return all((config.WHATSAPP_TOKEN, config.WHATSAPP_PHONE_NUMBER_ID, config.WHATSAPP_VERIFY_TOKEN, config.WHATSAPP_APP_SECRET))


def valid_signature(body: bytes, header: str) -> bool:
    """X-Hub-Signature-256: HMAC of the raw body with the app secret."""
    expected = "sha256=" + hmac.new(config.WHATSAPP_APP_SECRET.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), header.encode())


def parse(payload: dict) -> Iterator[Incoming]:
    """The patient messages of a webhook. Delivery receipts and events for other numbers are skipped."""
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            if value.get("metadata", {}).get("phone_number_id") != config.WHATSAPP_PHONE_NUMBER_ID:
                continue
            for m in value.get("messages", []):
                if sender := normalize_phone(m.get("from", "")):
                    yield Incoming(m["id"], sender, m.get("type", ""), m.get("text", {}).get("body", "").strip())


def render(final: dict) -> str:
    """The reply as one text message: WhatsApp has no slot buttons here, so choices are numbered."""
    lang, lines = final["lang"], [final["text"]]
    for card in final["cards"]:
        if card["type"] == "slots":
            lines += ["", *(f"*{i}.* {s['day']}, {s['time']} ({s['practitioner']})" for i, s in enumerate(card["slots"], 1)), "", _HINTS["pick"][lang]]
        elif card["type"] == "services":
            lines += ["", *(f"• {s['name']}: {s['price']} TND, {s['minutes']} min" for s in card["services"])]
        elif card["type"] == "appointments":
            lines += ["", *(f"• {a['service']}, {a['when']} ({a['practitioner']})" for a in card["appointments"])]
        elif card["type"] == "confirm":
            lines += ["", _HINTS["confirm"][lang]]
        elif card["type"] in ("booked", "rescheduled"):
            lines += ["", f"📍 {card['address']}"]
    return "\n".join(lines)


def _post(payload: dict) -> bool:
    try:
        response = httpx.post(f"{GRAPH_URL}/{config.WHATSAPP_PHONE_NUMBER_ID}/messages", json={"messaging_product": "whatsapp", **payload},
                              headers={"Authorization": f"Bearer {config.WHATSAPP_TOKEN}"}, timeout=10)
    except httpx.HTTPError as exc:
        log.warning("send failed error=%s", type(exc).__name__)
        return False
    if response.is_error:
        log.warning("send refused status=%d", response.status_code)
    return response.is_success


def send_text(to: str, text: str) -> bool:
    return _post({"recipient_type": "individual", "to": to.lstrip("+"), "type": "text", "text": {"body": text[:4096], "preview_url": False}})


def mark_read(message_id: str) -> None:
    _post({"status": "read", "message_id": message_id, "typing_indicator": {"type": "text"}})


def handle(db: Session, message: Incoming) -> None:
    """Answer one message, once: Meta may deliver the same webhook several times."""
    if message.kind != "text" and message.kind not in MEDIA:
        return
    db.add(WhatsAppEvent(message_id=message.id, created_at=clock.now()))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return
    if not allow(db, "wa:" + message.sender, WHATSAPP_LIMIT, WHATSAPP_WINDOW_S):
        log.warning("rate limited channel=whatsapp")
        return
    mark_read(message.id)
    conversation_id = "wa:" + message.sender
    if message.kind != "text" or not message.text:
        conversation = db.get(Conversation, conversation_id)
        send_text(message.sender, _HINTS["media"][(conversation.state if conversation else {}).get("lang", "fr")])
        return
    *_, final = run_turn(db, get_llm(), conversation_id, "whatsapp", message.text[:config.MAX_MESSAGE_CHARS], sender=message.sender)
    send_text(message.sender, render(final))
