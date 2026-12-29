"""HTTP API: chat (SSE), clinic pages, calendar file, nightly reset."""
import hmac
import json
import logging
import re
import time
from collections.abc import Iterator
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy.orm import Session

from app import config
from app.agent.core import run_turn
from app.api import dashboard
from app.api.ratelimit import check_callbacks, check_chat
from app.channels import whatsapp
from app.clinic import DATA
from app.db import Appointment, SessionLocal
from app.llm import get_llm
from app.seed import ensure_ready, reset_demo

log = logging.getLogger("mawid.api")
router = APIRouter(prefix="/api")
SESSION_PATTERN = r"^[A-Za-z0-9-]{16,64}$"
STREAM_SECONDS = 55  # the browser reconnects by itself


def get_db() -> Iterator[Session]:
    ensure_ready()
    with SessionLocal() as db:
        yield db


def web_session(response: Response, x_session_id: Annotated[str, Header(max_length=64)] = "") -> str:
    """The visitor's own key, or "" for a guest. Only the web format: "wa:<phone>" would open a WhatsApp patient's bookings."""
    response.headers["Cache-Control"] = "no-store"
    return x_session_id if re.fullmatch(SESSION_PATTERN, x_session_id) else ""


Db = Annotated[Session, Depends(get_db)]
WebSession = Annotated[str, Depends(web_session)]


class Action(BaseModel):
    type: Literal["pick", "confirm", "change"]
    slot_id: str = Field(default="", max_length=40)


class ChatRequest(BaseModel):
    session_id: str = Field(pattern=SESSION_PATTERN)
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=config.MAX_MESSAGE_CHARS)]
    action: Action | None = None


def _sse(events: Iterator[dict]) -> StreamingResponse:
    body = (f"data: {json.dumps(e, ensure_ascii=False)}\n\n" for e in events)
    return StreamingResponse(body, media_type="text/event-stream", headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


@router.get("/health")
def health() -> dict[str, object]:
    return {"status": "ok", "demo": config.DEMO_MODE, "whatsapp": whatsapp.enabled()}


@router.post("/chat")
def chat(body: ChatRequest, request: Request, db: Db) -> StreamingResponse:
    check_chat(db, request)

    def events() -> Iterator[dict]:
        try:
            with SessionLocal() as session:
                yield from run_turn(session, get_llm(), body.session_id, "web", body.message, body.action.model_dump() if body.action else None)
        except Exception:  # noqa: BLE001 - the stream has started, so the error must be sent inside it
            log.exception("chat turn failed")
            yield {"type": "error", "message": "Something went wrong. Please try again."}

    return _sse(events())


@router.get("/dashboard")
def get_dashboard(db: Db, session_id: WebSession, day: date | None = None, booking: str = "") -> dict:
    return dashboard.build(db, session_id, day, booking)


@router.get("/patients")
def get_patients(db: Db, session_id: WebSession) -> dict:
    return {"patients": dashboard.patients(db, session_id)}


@router.get("/patients/{ref}")
def get_patient(ref: str, db: Db, session_id: WebSession) -> dict:
    if not (found := dashboard.patient(db, session_id, ref)):
        raise HTTPException(404, "Patient not found.")
    return found


@router.get("/callbacks")
def get_callbacks(db: Db, session_id: WebSession) -> dict:
    return dashboard.callbacks(db, session_id)


@router.post("/callbacks/{task_id}/{action}")
def change_callback(task_id: Annotated[int, Path(ge=1, le=2**31 - 1)], action: Literal["done", "undo"], request: Request, db: Db, session_id: WebSession) -> dict:
    check_callbacks(db, request)
    if not (found := dashboard.set_callback(db, session_id, task_id, action == "done")):
        raise HTTPException(404, "Call-back not found.")
    return found


@router.get("/clinic")
def get_clinic(response: Response) -> dict:
    """Everything the agent may answer from."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    return DATA


@router.get("/dashboard/stream")
def stream_dashboard(db: Db) -> StreamingResponse:
    """Sends a version whenever the agenda changes; the page then reloads /dashboard. No personal data here."""

    def events() -> Iterator[dict]:
        last, end = None, time.monotonic() + STREAM_SECONDS
        while time.monotonic() < end:
            with SessionLocal() as session:
                current = dashboard.version(session)
            yield {"type": "version" if current != last else "ping", "version": current}
            last = current
            time.sleep(1)

    return _sse(events())


@router.get("/appointments/{appointment_id}.ics")
def calendar_file(appointment_id: str, db: Db) -> Response:
    appointment = db.get(Appointment, appointment_id)
    if not appointment or appointment.status != "booked":
        raise HTTPException(404, "Appointment not found.")
    return Response(dashboard.ics(appointment), media_type="text/calendar", headers={"Content-Disposition": 'attachment; filename="appointment.ics"'})


@router.get("/cron/reset")
def nightly_reset(db: Db, authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not config.CRON_SECRET or not hmac.compare_digest(authorization.encode(), f"Bearer {config.CRON_SECRET}".encode()):
        raise HTTPException(401, "Unauthorized.")
    if not config.DEMO_MODE:
        raise HTTPException(409, "Not in demo mode: nothing was deleted.")
    return {"reset": reset_demo(db)}


webhooks = APIRouter(prefix="/webhooks")


@webhooks.get("/whatsapp")
def verify_whatsapp(mode: Annotated[str, Query(alias="hub.mode")] = "", token: Annotated[str, Query(alias="hub.verify_token")] = "", challenge: Annotated[str, Query(alias="hub.challenge")] = "") -> Response:
    """Meta calls this once, when the webhook URL is saved."""
    if not whatsapp.enabled():
        raise HTTPException(404, "WhatsApp is not configured.")
    if mode != "subscribe" or not hmac.compare_digest(token.encode(), config.WHATSAPP_VERIFY_TOKEN.encode()):
        raise HTTPException(403, "Wrong verify token.")
    return Response(challenge, media_type="text/plain")


@webhooks.post("/whatsapp")
async def receive_whatsapp(request: Request, x_hub_signature_256: Annotated[str, Header()] = "") -> dict[str, str]:
    if not whatsapp.enabled():
        raise HTTPException(404, "WhatsApp is not configured.")
    body = await request.body()
    if not whatsapp.valid_signature(body, x_hub_signature_256):
        raise HTTPException(401, "Invalid signature.")
    # Answered before returning: a serverless function may be frozen as soon as the response is sent.
    await run_in_threadpool(_answer_whatsapp, json.loads(body))
    return {"status": "ok"}


def _answer_whatsapp(payload: dict) -> None:
    ensure_ready()
    for message in whatsapp.parse(payload):
        try:
            with SessionLocal() as db:
                whatsapp.handle(db, message)
        except Exception:  # noqa: BLE001 - always answer 200, or Meta sends the whole batch again
            log.exception("whatsapp message failed")
