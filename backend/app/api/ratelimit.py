"""Fixed-window rate limits stored in the database, so they also hold across serverless instances."""
import hashlib
import time

from fastapi import HTTPException, Request
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import RateHit

CHAT_LIMIT, CHAT_WINDOW_S = 40, 600
WHATSAPP_LIMIT, WHATSAPP_WINDOW_S = 30, 600
CALLBACK_LIMIT, CALLBACK_WINDOW_S = 30, 600


def client_ip(request: Request) -> str:
    """The caller's IP: the last X-Forwarded-For entry is the one the host's proxy added, earlier ones can be forged."""
    last = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
    return last or (request.client.host if request.client else "unknown")


def allow(db: Session, who: str, limit: int, window_s: int) -> bool:
    """Count one hit for `who` (stored hashed) and tell whether it is still within the limit."""
    key, window = hashlib.sha256(who.encode()).hexdigest()[:40], int(time.time()) // window_s
    bump = update(RateHit).where(RateHit.key == key, RateHit.window == window).values(hits=RateHit.hits + 1)
    if not db.execute(bump).rowcount:  # type: ignore[attr-defined]
        try:
            db.add(RateHit(key=key, window=window, hits=1))
            db.commit()
            return limit >= 1
        except IntegrityError:  # a parallel request created the row first
            db.rollback()
            db.execute(bump)
    hits = db.scalar(select(RateHit.hits).where(RateHit.key == key, RateHit.window == window)) or 1
    db.commit()
    return hits <= limit


def check_callbacks(db: Session, request: Request) -> None:
    if not allow(db, "callbacks:" + client_ip(request), CALLBACK_LIMIT, CALLBACK_WINDOW_S):
        raise HTTPException(429, "Too many changes. Please wait a few minutes and try again.", headers={"Retry-After": str(CALLBACK_WINDOW_S)})


def check_chat(db: Session, request: Request) -> None:
    if not allow(db, "ip:" + client_ip(request), CHAT_LIMIT, CHAT_WINDOW_S):
        raise HTTPException(429, "Too many messages. Please wait a few minutes and try again.", headers={"Retry-After": str(CHAT_WINDOW_S)})
