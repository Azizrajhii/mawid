"""Demo data: a realistic, not full, agenda for this week and the next three, plus the nightly reset."""
import logging
import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete, insert, select
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.clinic import PRACTITIONERS, SERVICES
from app.config import DEMO_MODE
from app.db import Appointment, AppointmentMove, Base, Conversation, DemoState, Message, RateHit, SlotLock, SessionLocal, Task, TaskDone, WhatsAppEvent, engine
from app.scheduling import _ID_ALPHABET, STEP, Slot, _locks, new_appointment, working_windows

log = logging.getLogger("mawid.seed")
FIRST = ("Amine", "Sarra", "Youssef", "Meriem", "Hatem", "Olfa", "Nizar", "Rim", "Walid", "Hela", "Skander", "Dorra", "Fares", "Asma", "Bilel", "Lina")
LAST = ("Demo", "Exemple", "Fictif", "Specimen", "Essai", "Modele")
DAYS_AHEAD = 21
HISTORY_WEEKS = 4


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


def _seed_history(db: Session) -> None:
    """Past visits, cancellations and moves for the clinic pages. Everything is in the past and lock-free, so no bookable slot changes.

    It has its own random generator and ids: the sequence `_seed` and the evaluation depend on stays the same."""
    now = clock.now()
    rng = random.Random(f"history-{now.date()}")
    monday = now.date() - timedelta(days=now.weekday())
    seeded = list(db.scalars(select(Appointment).order_by(Appointment.start_at, Appointment.practitioner_id)))
    people = list({a.phone: a.patient_name for a in seeded}.items())
    people = rng.sample(people, min(90, len(people)))  # fewer people than visits: many come back

    def visits(first: date, last: date) -> list[dict]:
        """Back-to-back visits filling every working window between two dates."""
        rows = []
        for offset in range((last - first).days + 1):
            for p in PRACTITIONERS.values():
                for start, end in working_windows(p, first + timedelta(days=offset)):
                    while fitting := [s for s in p.services if start + timedelta(minutes=SERVICES[s].minutes) <= end]:
                        service, (phone, name) = SERVICES[rng.choice(fitting)], rng.choice(people)
                        booked_at = start - timedelta(minutes=rng.randrange(24 * 60, 9 * 24 * 60))
                        rows.append({"id": "MW-H" + "".join(rng.choice(_ID_ALPHABET) for _ in range(7)), "practitioner_id": p.id, "service_id": service.id, "start_at": start,
                                     "end_at": start + timedelta(minutes=service.minutes), "patient_name": name, "phone": phone, "notes": "", "session_id": "",
                                     "channel": rng.choices(("desk", "web", "whatsapp"), (2, 3, 2))[0], "status": "booked", "created_at": booked_at, "updated_at": booked_at})
                        start += timedelta(minutes=30 * -(-service.minutes // 30))
        return rows

    history: list[dict] = []
    for week in range(HISTORY_WEEKS, 0, -1):
        first = monday - timedelta(weeks=week)
        possible = visits(first, first + timedelta(days=5))
        history += rng.sample(possible, min(rng.randint(35, 45), len(possible) * 6 // 10))  # fewer in a week with holidays
    recent = [v for v in visits(now.date() - timedelta(days=6), now.date()) if now - timedelta(days=6) <= v["start_at"] < now]
    for v in rng.sample(recent, min(5, len(recent))):
        history.append(v | {"status": "cancelled", "updated_at": v["start_at"] - timedelta(minutes=rng.randrange(2 * 60, 20 * 60))})
    if history:
        db.execute(insert(Appointment), history)

    moves = []
    movable = [a for a in seeded if a.start_at > now and a.created_at < now - timedelta(days=1)]
    for a in rng.sample(movable, min(4, len(movable))):
        moved_at = a.created_at + timedelta(minutes=rng.randrange(30, 12 * 60))
        days = [a.start_at + timedelta(days=d) for d in (-3, -2, -1, 1, 2, 3, 4, 5)]
        old = [t for t in days if t > moved_at and any(x <= t and t + (a.end_at - a.start_at) <= y for x, y in working_windows(PRACTITIONERS[a.practitioner_id], t.date()))]
        if old:
            moves.append({"appointment_id": a.id, "from_practitioner_id": a.practitioner_id, "from_start": rng.choice(old),
                          "to_practitioner_id": a.practitioner_id, "to_start": a.start_at, "moved_at": moved_at})
    if moves:
        db.execute(insert(AppointmentMove), moves)


def reset_demo(db: Session) -> bool:
    """Wipe every booking, conversation and task, then seed a fresh agenda. False if another instance is doing it."""
    try:
        for model in (SlotLock, AppointmentMove, Appointment, Message, Conversation, TaskDone, Task, WhatsAppEvent, RateHit, DemoState):
            db.execute(delete(model))
        db.add(DemoState(id=1, seeded_on=clock.now().date()))
        db.flush()
        _seed(db)
        _seed_history(db)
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
    try:
        Base.metadata.create_all(engine)
    except DBAPIError:  # another instance created the new tables between the check and the CREATE
        Base.metadata.create_all(engine)
    if DEMO_MODE:
        with SessionLocal() as db:
            state = db.get(DemoState, 1)
            if state is None or state.seeded_on != today:
                reset_demo(db)
    _ready_on = today
