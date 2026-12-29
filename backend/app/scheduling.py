"""The scheduling engine: every booking rule is enforced here, whatever the caller (or the model) asks for."""
import re
import secrets
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.clinic import DATA, DAYS, HOLIDAYS, OPENING, PRACTITIONERS, SERVICES, Practitioner, Service
from app.db import Appointment, SlotLock

CELL = timedelta(minutes=15)
LEAD_TIME = timedelta(hours=DATA["lead_time_hours"])
HORIZON = timedelta(days=DATA["booking_horizon_days"])
STEP = timedelta(minutes=DATA["slot_step_minutes"])
FREE_CHANGE = timedelta(hours=24)
_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class BookingError(Exception):
    """A rule refused the request. `code` is stable, the message is for the model and the logs."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class Slot:
    practitioner: Practitioner
    start: datetime

    @property
    def id(self) -> str:
        return f"{self.practitioner.id}-{self.start:%Y%m%d-%H%M}"


def parse_slot_id(slot_id: str) -> Slot:
    m = re.fullmatch(r"([a-z]+)-(\d{8}-\d{4})", slot_id or "")
    try:
        return Slot(PRACTITIONERS[m[1]], datetime.strptime(m[2], "%Y%m%d-%H%M"))  # type: ignore[index]
    except (TypeError, KeyError, ValueError):
        raise BookingError("unknown_slot", "This slot id does not exist.") from None


def closed_reason(day: date) -> str | None:
    """'holiday', 'closed' or None when the clinic is open that day."""
    if day in HOLIDAYS:
        return "holiday"
    return None if DAYS[day.weekday()] in OPENING else "closed"


def working_windows(p: Practitioner, day: date) -> list[tuple[datetime, datetime]]:
    """When the practitioner works that day: inside clinic hours, without the lunch break."""
    key = DAYS[day.weekday()]
    if closed_reason(day) or key not in p.hours:
        return []
    at = lambda t: datetime.combine(day, t)  # noqa: E731
    start, end = max(p.hours[key][0], OPENING[key][0]), min(p.hours[key][1], OPENING[key][1])
    windows = [(start, min(end, p.lunch[0])), (max(start, p.lunch[1]), end)]
    return [(at(a), at(b)) for a, b in windows if a < b]


def check_rules(slot: Slot, service: Service) -> None:
    """Raise BookingError unless the slot respects every rule except being free (the database decides that)."""
    now, end = clock.now(), slot.start + timedelta(minutes=service.minutes)
    if service.id not in slot.practitioner.services:
        raise BookingError("wrong_practitioner", f"{slot.practitioner.name} does not provide {service.id}.")
    if slot.start < now:
        raise BookingError("past", "This slot is in the past.")
    if slot.start < now + LEAD_TIME:
        raise BookingError("lead_time", f"Bookings need at least {DATA['lead_time_hours']} hours' notice.")
    if slot.start > now + HORIZON:
        raise BookingError("too_far", f"Bookings open {DATA['booking_horizon_days']} days ahead.")
    if reason := closed_reason(slot.start.date()):
        raise BookingError(reason, "The clinic is closed that day.")
    midnight = datetime.combine(slot.start.date(), time())
    if (slot.start - midnight) % STEP or not any(a <= slot.start and end <= b for a, b in working_windows(slot.practitioner, slot.start.date())):
        raise BookingError("outside_hours", "The appointment does not fit in the practitioner's working hours.")


def _cells(start: datetime, end: datetime) -> Iterator[datetime]:
    while start < end:
        yield start
        start += CELL


def free_slots(db: Session, service: Service, date_from: date, date_to: date, practitioner: Practitioner | None = None, part_of_day: str | None = None) -> list[Slot]:
    """Every free, bookable slot between two dates (inclusive), earliest first."""
    now = clock.now()
    day, last = max(date_from, now.date()), min(date_to, (now + HORIZON).date())
    team = [p for p in PRACTITIONERS.values() if service.id in p.services and (practitioner is None or p == practitioner)]
    if day > last or not team:
        return []
    rows = db.execute(select(SlotLock.practitioner_id, SlotLock.cell_at).where(SlotLock.cell_at >= datetime.combine(day, time()), SlotLock.cell_at < datetime.combine(last + timedelta(days=1), time())))
    taken = {(pid, cell) for pid, cell in rows}
    length = timedelta(minutes=service.minutes)
    found: list[Slot] = []
    while day <= last:
        for p in team:
            for start, end in working_windows(p, day):
                while start + length <= end:
                    in_part = not part_of_day or {"morning": start.hour < 12, "afternoon": start.hour >= 12, "evening": start.hour >= 16}.get(part_of_day, True)
                    if in_part and start >= now + LEAD_TIME and not any((p.id, c) in taken for c in _cells(start, start + length)):
                        found.append(Slot(p, start))
                    start += STEP
        day += timedelta(days=1)
    return sorted(found, key=lambda s: s.start)


def _locks(appointment: Appointment) -> list[SlotLock]:
    return [SlotLock(practitioner_id=appointment.practitioner_id, cell_at=c, appointment_id=appointment.id) for c in _cells(appointment.start_at, appointment.end_at)]


def new_appointment(slot: Slot, service: Service, patient_name: str, phone: str, channel: str, session_id: str = "", notes: str = "") -> Appointment:
    now = clock.now()
    return Appointment(
        id="MW-" + "".join(secrets.choice(_ID_ALPHABET) for _ in range(8)), practitioner_id=slot.practitioner.id, service_id=service.id,
        start_at=slot.start, end_at=slot.start + timedelta(minutes=service.minutes), patient_name=patient_name, phone=phone, notes=notes[:300],
        channel=channel, session_id=session_id, status="booked", created_at=now, updated_at=now,
    )


def book(db: Session, slot: Slot, service: Service, patient_name: str, phone: str, channel: str, session_id: str = "", notes: str = "") -> Appointment:
    """Book in one transaction. If two requests race for a slot, the unique lock lets exactly one through."""
    check_rules(slot, service)
    db.commit()  # end the read transaction, so the insert waits for a concurrent writer instead of failing on SQLite
    appointment = new_appointment(slot, service, patient_name, phone, channel, session_id, notes)
    try:
        db.add(appointment)
        db.flush()
        db.add_all(_locks(appointment))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise BookingError("slot_taken", "This slot has just been taken.") from None
    return appointment


def _owned(db: Session, appointment_id: str, phone: str) -> Appointment:
    appointment = db.get(Appointment, appointment_id)
    # Same error for "does not exist" and "wrong phone": never reveal that someone else's booking exists.
    if not appointment or appointment.phone != phone or appointment.status != "booked":
        raise BookingError("not_found", "No active appointment with this id for this phone number.")
    if appointment.start_at < clock.now():
        raise BookingError("past", "This appointment is in the past.")
    return appointment


def is_late_change(appointment: Appointment) -> bool:
    """Less than 24 h before the visit: still allowed, but the patient is asked to call too."""
    return appointment.start_at - clock.now() < FREE_CHANGE


def reschedule(db: Session, appointment_id: str, phone: str, slot: Slot) -> Appointment:
    appointment = _owned(db, appointment_id, phone)
    service = SERVICES[appointment.service_id]
    check_rules(slot, service)
    db.commit()
    try:
        db.execute(delete(SlotLock).where(SlotLock.appointment_id == appointment.id))
        appointment.practitioner_id, appointment.start_at = slot.practitioner.id, slot.start
        appointment.end_at, appointment.updated_at = slot.start + timedelta(minutes=service.minutes), clock.now()
        db.add_all(_locks(appointment))
        db.commit()
    except IntegrityError:
        db.rollback()  # the old appointment and its locks are untouched
        raise BookingError("slot_taken", "This slot has just been taken.") from None
    return appointment


def cancel(db: Session, appointment_id: str, phone: str) -> Appointment:
    appointment = _owned(db, appointment_id, phone)
    db.execute(delete(SlotLock).where(SlotLock.appointment_id == appointment.id))
    appointment.status, appointment.updated_at = "cancelled", clock.now()
    db.commit()
    return appointment


def find_by_phone(db: Session, phone: str) -> list[Appointment]:
    query = select(Appointment).where(Appointment.phone == phone, Appointment.status == "booked", Appointment.start_at >= clock.now())
    return list(db.scalars(query.order_by(Appointment.start_at)))
