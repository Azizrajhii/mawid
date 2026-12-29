"""Demo data: a realistic, not full, agenda for this week and the next three, plus the nightly reset."""
import logging
import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.clinic import PRACTITIONERS, SERVICES
from app.config import DEMO_MODE
from app.db import Appointment, Base, Conversation, DemoState, Message, RateHit, SlotLock, SessionLocal, Task, WhatsAppEvent, engine
from app.scheduling import STEP, Slot, _locks, new_appointment, working_windows

log = logging.getLogger("mawid.seed")
FIRST = ("Amine", "Sarra", "Youssef", "Meriem", "Hatem", "Olfa", "Nizar", "Rim", "Walid", "Hela", "Skander", "Dorra", "Fares", "Asma", "Bilel", "Lina")
LAST = ("Demo", "Exemple", "Fictif", "Specimen", "Essai", "Modele")
DAYS_AHEAD = 21


def _seed(db: Session) -> None:
    now = clock.now()
    rng = random.Random(now.date().toordinal())
    monday = now.date() - timedelta(days=now.weekday())
    for offset in range((now.date() - monday).days + DAYS_AHEAD + 1):
        day = monday + timedelta(days=offset)
        for p in PRACTITIONERS.values():
            load = rng.uniform(0.3, 0.6)
            for start, end in working_windows(p, day):
                while start < end:
                    fitting = [s for s in p.services if start + timedelta(minutes=SERVICES[s].minutes) <= end]
                    if not fitting or rng.random() > load:
                        start += STEP
                        continue
                    a = new_appointment(Slot(p, start), SERVICES[rng.choice(fitting)], f"{rng.choice(FIRST)} {rng.choice(LAST)}",
                                        f"+216000{rng.randrange(10**5):05d}", rng.choices(("desk", "web", "whatsapp"), (2, 3, 2))[0])
                    a.created_at = a.updated_at = min(now, start) - timedelta(minutes=rng.randrange(30, 6 * 24 * 60))
                    db.add(a)
                    db.flush()
                    db.add_all(_locks(a))
                    start = datetime.combine(day, a.end_at.time())
                    if start.minute % 30:
                        start += timedelta(minutes=15)
    db.add(Task(reason="Question sur un devis de gouttière", phone="+21600000001", channel="whatsapp", created_at=now - timedelta(minutes=95)))
    db.add(Task(reason="Asks for the CNAM form from the last visit", phone="+21600000002", channel="web", created_at=now - timedelta(hours=4)))


def reset_demo(db: Session) -> bool:
    """Wipe every booking, conversation and task, then seed a fresh agenda. False if another instance is doing it."""
    try:
        for model in (SlotLock, Appointment, Message, Conversation, Task, WhatsAppEvent, RateHit, DemoState):
            db.execute(delete(model))
        db.add(DemoState(id=1, seeded_on=clock.now().date()))
        db.flush()
        _seed(db)
        db.commit()
    except IntegrityError:
        db.rollback()
        return False
    log.info("demo reset done")
    return True


_ready_on: date | None = None


def ensure_ready() -> None:
    """Create the tables once per process and, in demo mode, start every day with a fresh agenda.

    Called before each request: serverless hosts may not run start-up hooks, and the nightly cron can fail."""
    global _ready_on
    today = clock.now().date()
    if _ready_on == today:
        return
    Base.metadata.create_all(engine)
    if DEMO_MODE:
        with SessionLocal() as db:
            state = db.get(DemoState, 1)
            if state is None or state.seeded_on != today:
                reset_demo(db)
    _ready_on = today
