"""What the clinic sees: agenda, patients, call-backs and simple counts. Everything is masked here, before it leaves the server."""
import hashlib
import hmac
import re
from collections.abc import Iterable
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.clinic import DATA, DAYS, HOLIDAYS, OPENING, PRACTITIONERS, SERVICES
from app.config import CRON_SECRET, DATABASE_URL, SERVERLESS
from app.db import Appointment, AppointmentMove, Task, TaskDone
from app.scheduling import _ID_ALPHABET, closed_reason, working_windows

MAX_LATEST = 8
MAX_CALLBACKS = 100
_BOOKING_ID = re.compile(r"MW-[A-Z2-9]{8}")


def mask(name: str) -> str:
    """'Sami Demo' becomes 'S••• D•••': visitors never see what others typed."""
    return " ".join(part[0].upper() + "•••" for part in name.split())


def mask_phone(phone: str) -> str:
    return "+216 •• ••• •••" if phone.startswith("+216") else "+••• ••• •••"


def _ref(prefix: str, length: int, *parts: str) -> str:
    """A short public name for a masked record. Keyed, so a phone number cannot be guessed back from it."""
    digest = hmac.new((CRON_SECRET or DATABASE_URL).encode(), "\0".join((prefix, *parts)).encode(), hashlib.sha256).digest()
    return f"{prefix}-" + "".join(_ID_ALPHABET[b % 32] for b in digest[:length])


def _patient_ref(a: Appointment) -> str:
    """Session and phone together: visitors of the public demo all type the same phone number."""
    return _ref("P", 5, a.session_id, a.phone)


def version(db: Session) -> str:
    """Changes whenever the dashboard would look different."""
    count, last = db.execute(select(func.count(Appointment.id), func.max(Appointment.updated_at))).one()
    booked = db.scalar(select(func.count(Appointment.id)).where(Appointment.status == "booked"))
    done, last_done = db.execute(select(func.count(TaskDone.task_id), func.max(TaskDone.done_at))).one()
    return f"{count}-{booked}-{last}-{db.scalar(select(func.max(Task.id)))}-{done}-{last_done}"


def _visits(db: Session, rows: Iterable[Appointment], session_id: str) -> list[dict]:
    rows = list(rows)
    moves: dict[str, list[dict]] = {}
    for m in db.scalars(select(AppointmentMove).where(AppointmentMove.appointment_id.in_([a.id for a in rows])).order_by(AppointmentMove.id)):
        moves.setdefault(m.appointment_id, []).append({"from_practitioner_id": m.from_practitioner_id, "from": m.from_start.isoformat(),
                                                       "to_practitioner_id": m.to_practitioner_id, "to": m.to_start.isoformat(), "at": m.moved_at.isoformat()})
    return [_visit(a, session_id, moves.get(a.id, [])) for a in rows]


def _visit(a: Appointment, session_id: str, moves: list[dict]) -> dict:
    mine = bool(session_id) and a.session_id == session_id
    return {
        "ref": _ref("V", 8, a.id), "status": a.status, "price": SERVICES[a.service_id].price, "patient_ref": _patient_ref(a), "booked_at": a.created_at.isoformat(),
        "moves": moves, "cancelled_at": a.updated_at.isoformat() if a.status == "cancelled" else None,
        "key": f"{a.practitioner_id}-{a.start_at:%Y%m%d%H%M}", "id": a.id if mine else None, "practitioner_id": a.practitioner_id, "service": SERVICES[a.service_id].name["en"],
        "date": f"{a.start_at:%Y-%m-%d}", "start": f"{a.start_at:%H:%M}", "end": f"{a.end_at:%H:%M}", "patient": a.patient_name if mine else mask(a.patient_name),
        "channel": a.channel, "mine": mine,
    }


def _next_open_day(now: datetime) -> date:
    """Today until closing time, then the next day the clinic opens."""
    day = now.date()
    while closed_reason(day) or now >= datetime.combine(day, OPENING[DAYS[day.weekday()]][1]):
        day += timedelta(days=1)
    return day


_IS_DONE = (TaskDone.task_id == Task.id) & (TaskDone.task_created_at == Task.created_at)


def _open_tasks():
    return select(Task).outerjoin(TaskDone, _IS_DONE).where(TaskDone.task_id.is_(None))



def _task(t: Task, session_id: str) -> dict:
    """What other visitors wrote stays private: only seeded tasks and one's own show their reason."""
    mine = bool(session_id) and t.session_id == session_id
    return {"id": t.id, "reason": t.reason if mine or not t.session_id else "Call-back request", "phone": (t.phone if mine else mask_phone(t.phone)) if t.phone else None,
            "channel": t.channel, "mine": mine, "created_at": t.created_at.isoformat()}


def _open_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(_open_tasks().subquery())) or 0


def _kpis(db: Session, now: datetime) -> dict:
    today = datetime.combine(now.date(), time())
    monday = today - timedelta(days=now.weekday()) if now.weekday() < 6 else today + timedelta(days=1)

    def by_channel(*where) -> dict[str, int]:
        counts = {channel: n for channel, n in db.execute(select(Appointment.channel, func.count(Appointment.id)).where(Appointment.status == "booked", *where).group_by(Appointment.channel))}
        return {channel: counts.get(channel, 0) for channel in ("web", "whatsapp", "desk")}

    week = by_channel(Appointment.start_at >= monday, Appointment.start_at < monday + timedelta(days=6))
    return {
        "visits_today": sum(by_channel(Appointment.start_at >= today, Appointment.start_at < today + timedelta(days=1)).values()),
        "week": {"from": f"{monday:%Y-%m-%d}", "to": f"{monday + timedelta(days=5):%Y-%m-%d}", "total": sum(week.values()), **week},
        "booked_today": by_channel(Appointment.created_at >= today),
        "cancelled_7d": db.scalar(select(func.count(Appointment.id)).where(Appointment.status == "cancelled", Appointment.updated_at >= now - timedelta(days=7))),
        "callbacks_open": _open_count(db),
    }


def build(db: Session, session_id: str, day: date | None, booking: str = "") -> dict:
    now = clock.now()
    own = db.get(Appointment, booking) if session_id and _BOOKING_ID.fullmatch(booking) else None
    if own and own.session_id != session_id:
        own = None
    if day and abs((day - now.date()).days) > 366:  # nothing to show, and the calendar has an end
        day = None
    day = day or (own.start_at.date() if own else _next_open_day(now))
    monday = day - timedelta(days=day.weekday())
    days = [monday + timedelta(days=i) for i in range(6)]
    booked = select(Appointment).where(Appointment.status == "booked").order_by(Appointment.start_at)

    def between(first: date, last: date) -> list[dict]:
        rows = db.scalars(booked.where(Appointment.start_at >= datetime.combine(first, time()), Appointment.start_at < datetime.combine(last + timedelta(days=1), time())))
        return _visits(db, rows, session_id)

    week = between(days[0], days[-1])
    today = [a for a in week if a["date"] == f"{now:%Y-%m-%d}"] if now.date() in days else between(now.date(), now.date())
    kpis = _kpis(db, now)
    latest = db.scalars(select(Appointment).order_by(Appointment.created_at.desc(), Appointment.id).limit(MAX_LATEST))
    return {
        "clinic": DATA["name"], "now": now.isoformat(), "today": f"{now:%Y-%m-%d}", "version": version(db), "live": "poll" if SERVERLESS else "sse",
        "practitioners": [{"id": p.id, "name": p.name, "initials": p.initials, "role": p.role["en"],
                           "windows": {f"{d}": [[f"{a:%H:%M}", f"{b:%H:%M}"] for a, b in working_windows(p, d)] for d in days}} for p in PRACTITIONERS.values()],
        "week": [{"date": f"{d}", "closed": closed_reason(d), "holiday": HOLIDAYS[d]["en"] if d in HOLIDAYS else None, "count": sum(a["date"] == f"{d}" for a in week)} for d in days],
        "appointments": week,
        "today_list": today,
        "tasks": [_task(t, session_id) for t in db.scalars(_open_tasks().order_by(Task.created_at.desc(), Task.id.desc()).limit(8))],
        "stats": {"today": len(today), "web": kpis["booked_today"]["web"], "whatsapp": kpis["booked_today"]["whatsapp"]},
        "day": f"{day}", "kpis": kpis, "latest": _visits(db, latest, session_id), "highlight": _visits(db, [own], session_id)[0] if own else None,
    }


def _patient(ref: str, rows: list[Appointment], session_id: str, now: datetime) -> dict:
    """One patient from their appointments, sorted by start time."""
    newest = max(rows, key=lambda a: a.created_at)
    mine = bool(session_id) and newest.session_id == session_id
    booked = [a for a in rows if a.status == "booked"]
    brief = lambda a: a and {"date": f"{a.start_at:%Y-%m-%d}", "start": f"{a.start_at:%H:%M}", "service": SERVICES[a.service_id].name["en"]}  # noqa: E731
    return {
        "ref": ref, "name": newest.patient_name if mine else mask(newest.patient_name), "phone": newest.phone if mine else mask_phone(newest.phone), "mine": mine,
        "visits": len(booked), "cancelled": len(rows) - len(booked), "last": brief(next((a for a in reversed(booked) if a.start_at < now), None)),
        "next": brief(next((a for a in booked if a.start_at >= now), None)), "channel": newest.channel,
    }


def _by_patient(db: Session) -> dict[str, list[Appointment]]:
    groups: dict[str, list[Appointment]] = {}
    for a in db.scalars(select(Appointment).order_by(Appointment.start_at, Appointment.id)):
        groups.setdefault(_patient_ref(a), []).append(a)
    return groups


def patients(db: Session, session_id: str) -> list[dict]:
    """One's own first, then the next visit soonest, then the last visit most recent."""
    now = clock.now()
    found = [_patient(ref, rows, session_id, now) for ref, rows in _by_patient(db).items()]
    found.sort(key=lambda p: (p["last"]["date"], p["last"]["start"]) if p["last"] else ("", ""), reverse=True)
    return sorted(found, key=lambda p: (not p["mine"], p["next"] is None, (p["next"]["date"], p["next"]["start"]) if p["next"] else ("", "")))


def patient(db: Session, session_id: str, ref: str) -> dict | None:
    rows = _by_patient(db).get(ref)
    return {"patient": _patient(ref, rows, session_id, clock.now()), "visits": _visits(db, rows[::-1], session_id)} if rows else None


def _callback(t: Task, done_at: datetime | None, session_id: str) -> dict:
    return {**_task(t, session_id), "done_at": done_at.isoformat() if done_at else None}


def callbacks(db: Session, session_id: str) -> dict:
    rows = db.execute(select(Task, TaskDone.done_at).outerjoin(TaskDone, _IS_DONE).order_by(Task.created_at.desc(), Task.id.desc()).limit(MAX_CALLBACKS))
    return {"open": _open_count(db), "callbacks": [_callback(t, done_at, session_id) for t, done_at in rows]}


def set_callback(db: Session, session_id: str, task_id: int, done: bool) -> dict | None:
    """Mark a call-back as done or open again. Doing either twice changes nothing."""
    task = db.get(Task, task_id)
    if not task:
        return None
    row = db.get(TaskDone, task_id)
    if row and not (done and row.task_created_at == task.created_at):  # undone, or left by an older task with this id
        db.delete(row)
        db.flush()
        row = None
    if done and not row:
        db.add(row := TaskDone(task_id=task_id, task_created_at=task.created_at, done_at=clock.now()))
    try:
        db.commit()
    except IntegrityError:  # someone else marked it at the same moment
        db.rollback()
        row = db.get(TaskDone, task_id)
    return {"open": _open_count(db), "callback": _callback(task, row.done_at if row else None, session_id)}


def ics(a: Appointment) -> str:
    """A calendar file. Tunis is UTC+1 all year."""
    utc = lambda t: f"{t - timedelta(hours=1):%Y%m%dT%H%M%SZ}"  # noqa: E731
    clean = lambda s: re.sub(r"([,;\\])", r"\\\1", s)  # noqa: E731
    service = SERVICES[a.service_id]
    return "\r\n".join((
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mawid//Fictional demo clinic//EN", "BEGIN:VEVENT", f"UID:{a.id}@mawid.demo", f"DTSTAMP:{utc(a.updated_at)}",
        f"DTSTART:{utc(a.start_at)}", f"DTEND:{utc(a.end_at)}", f"SUMMARY:{clean(service.name['fr'])} - {clean(PRACTITIONERS[a.practitioner_id].name)} (demo)",
        f"LOCATION:{clean(DATA['address'])}", f"DESCRIPTION:{clean(DATA['name'] + '. ' + DATA['notice'])}", "END:VEVENT", "END:VCALENDAR", "",
    ))
