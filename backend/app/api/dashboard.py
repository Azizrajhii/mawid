"""What the clinic sees: the week's agenda, today's list, call-back tasks and simple counts."""
import re
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.clinic import DATA, HOLIDAYS, PRACTITIONERS, SERVICES
from app.config import SERVERLESS
from app.db import Appointment, Task
from app.scheduling import closed_reason, working_windows


def mask(name: str) -> str:
    """'Sami Demo' becomes 'S••• D•••': visitors never see what others typed."""
    return " ".join(part[0].upper() + "•••" for part in name.split())


def version(db: Session) -> str:
    """Changes whenever the dashboard would look different."""
    count, last = db.execute(select(func.count(Appointment.id), func.max(Appointment.updated_at))).one()
    booked = db.scalar(select(func.count(Appointment.id)).where(Appointment.status == "booked"))
    return f"{count}-{booked}-{last}-{db.scalar(select(func.max(Task.id)))}"


def _appointment(a: Appointment, session_id: str) -> dict:
    mine = bool(session_id) and a.session_id == session_id
    return {
        "key": f"{a.practitioner_id}-{a.start_at:%Y%m%d%H%M}", "id": a.id if mine else None, "practitioner_id": a.practitioner_id, "service": SERVICES[a.service_id].name["en"],
        "date": f"{a.start_at:%Y-%m-%d}", "start": f"{a.start_at:%H:%M}", "end": f"{a.end_at:%H:%M}", "patient": a.patient_name if mine else mask(a.patient_name),
        "channel": a.channel, "mine": mine,
    }


def build(db: Session, session_id: str, day: date | None) -> dict:
    now = clock.now()
    day = day or now.date()
    monday = day - timedelta(days=day.weekday())
    days = [monday + timedelta(days=i) for i in range(6)]
    booked = select(Appointment).where(Appointment.status == "booked").order_by(Appointment.start_at)

    def between(first: date, last: date) -> list[dict]:
        rows = db.scalars(booked.where(Appointment.start_at >= datetime.combine(first, time()), Appointment.start_at < datetime.combine(last + timedelta(days=1), time())))
        return [_appointment(a, session_id) for a in rows]

    week = between(days[0], days[-1])
    today = [a for a in week if a["date"] == f"{now:%Y-%m-%d}"] if now.date() in days else between(now.date(), now.date())
    since = datetime.combine(now.date(), time())
    counts = db.execute(select(Appointment.channel, func.count(Appointment.id)).where(Appointment.created_at >= since, Appointment.status == "booked").group_by(Appointment.channel))
    by_channel = {channel: count for channel, count in counts}
    tasks = db.scalars(select(Task).order_by(Task.created_at.desc()).limit(8))
    return {
        "clinic": DATA["name"], "now": now.isoformat(), "today": f"{now:%Y-%m-%d}", "version": version(db), "live": "poll" if SERVERLESS else "sse",
        "practitioners": [{"id": p.id, "name": p.name, "initials": p.initials, "role": p.role["en"],
                           "windows": {f"{d}": [[f"{a:%H:%M}", f"{b:%H:%M}"] for a, b in working_windows(p, d)] for d in days}} for p in PRACTITIONERS.values()],
        "week": [{"date": f"{d}", "closed": closed_reason(d), "holiday": HOLIDAYS[d]["en"] if d in HOLIDAYS else None, "count": sum(a["date"] == f"{d}" for a in week)} for d in days],
        "appointments": week,
        "today_list": today,
        # What other visitors wrote stays private: only seeded tasks and one's own show their reason.
        "tasks": [{"id": t.id, "reason": t.reason if t.session_id in ("", session_id) else "Call-back request", "phone": re.sub(r"\d(?=\d{0,4}$)", "•", t.phone) if t.phone else None,
                   "channel": t.channel, "mine": bool(session_id) and t.session_id == session_id, "created_at": t.created_at.isoformat()} for t in tasks],
        "stats": {"today": len(today), "web": by_channel.get("web", 0), "whatsapp": by_channel.get("whatsapp", 0)},
    }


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
