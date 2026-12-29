from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import pytest
from sqlalchemy import func, select

from app.clinic import PRACTITIONERS, SERVICES, match_service
from app.db import Appointment, SessionLocal, SlotLock
from app.scheduling import BookingError, book, cancel, find_by_phone, free_slots, is_late_change, parse_slot_id, reschedule
from app.seed import reset_demo

PHONE = "+21620123456"
CLEANING = SERVICES["detartrage"]


def make(db, slot_id="amel-20270105-1000", service="detartrage", phone=PHONE):
    return book(db, parse_slot_id(slot_id), SERVICES[service], "Sami Demo", phone, "web", "session-1")


@pytest.mark.parametrize(("slot_id", "service", "code"), [
    ("amel-20270103-1000", "detartrage", "past"),
    ("amel-20270104-1030", "detartrage", "lead_time"),       # now is 09:00, 2 h notice needed
    ("amel-20270604-1000", "detartrage", "too_far"),
    ("amel-20270110-1000", "detartrage", "closed"),          # Sunday
    ("amel-20270320-1000", "detartrage", "holiday"),         # Independence Day, a Saturday
    ("amel-20270105-0830", "detartrage", "outside_hours"),
    ("amel-20270105-1800", "detartrage", "outside_hours"),
    ("amel-20270105-1300", "detartrage", "outside_hours"),   # lunch
    ("amel-20270105-1200", "devitalisation", "outside_hours"),  # 90 min would run into lunch
    ("amel-20270105-1700", "devitalisation", "outside_hours"),  # 90 min would run past closing
    ("amel-20270109-1230", "blanchiment", "outside_hours"),  # Saturday closes at 13:00
    ("amel-20270105-1010", "detartrage", "outside_hours"),   # off the 30-minute grid
    ("karim-20270105-1000", "ortho-consultation", "outside_hours"),  # does not work on Tuesdays
    ("karim-20270106-1000", "detartrage", "wrong_practitioner"),
    ("nobody-20270105-1000", "detartrage", "unknown_slot"),
    ("amel-20271399-1000", "detartrage", "unknown_slot"),
])
def test_rules_refuse(db, slot_id, service, code):
    with pytest.raises(BookingError) as err:
        make(db, slot_id, service)
    assert err.value.code == code
    assert db.scalar(select(func.count(Appointment.id))) == 0


def test_edges_that_must_work(db):
    make(db, "amel-20270104-1100")                      # exactly 2 h notice
    make(db, "amel-20270105-1130", "devitalisation")    # ends exactly at lunch
    make(db, "amel-20270105-1630", "devitalisation")    # ends exactly at closing


def test_overlap_is_a_double_booking(db):
    make(db, "amel-20270105-1000", "devitalisation")    # 10:00 to 11:30
    for taken in ("amel-20270105-1000", "amel-20270105-1100", "amel-20270105-0930"):
        service = "blanchiment" if taken.endswith("0930") else "detartrage"
        with pytest.raises(BookingError, match="taken"):
            make(db, taken, service)
    make(db, "amel-20270105-1130")
    make(db, "ines-20270105-1000", "pediatrie")         # another practitioner is free


def test_concurrent_bookings_one_wins(db):
    def attempt(i: int) -> str:
        with SessionLocal() as session:
            try:
                return make(session, phone=f"+2162000000{i}").id
            except BookingError as exc:
                return exc.code

    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(attempt, range(8)))
    assert results.count("slot_taken") == 7
    assert db.scalar(select(func.count(Appointment.id))) == 1


def test_free_slots(db):
    day = date(2027, 1, 5)
    ids = {s.id for s in free_slots(db, CLEANING, day, day)}
    assert "amel-20270105-0900" in ids and "amel-20270105-1300" not in ids and "amel-20270105-1730" in ids
    make(db)
    assert "amel-20270105-1000" not in {s.id for s in free_slots(db, CLEANING, day, day)}
    assert all(s.start.hour < 12 for s in free_slots(db, CLEANING, day, day, part_of_day="morning"))
    assert all(s.start.hour >= 12 for s in free_slots(db, CLEANING, day, day, part_of_day="afternoon"))
    assert free_slots(db, CLEANING, date(2027, 1, 10), date(2027, 1, 10)) == []           # Sunday
    assert free_slots(db, CLEANING, day, day, PRACTITIONERS["karim"]) == []               # not his service
    assert free_slots(db, CLEANING, date(2027, 1, 4), date(2027, 1, 4))[0].start == datetime(2027, 1, 4, 11)  # lead time


def test_every_free_slot_can_be_booked(db):
    for service in SERVICES.values():
        for slot in free_slots(db, service, date(2027, 1, 4), date(2027, 1, 9))[::7]:
            appointment = book(db, slot, service, "Sami Demo", PHONE, "web")
            cancel(db, appointment.id, PHONE)


def test_reschedule(db):
    appointment = make(db)
    make(db, "amel-20270106-1000", phone="+21699999999")
    with pytest.raises(BookingError, match="phone"):
        reschedule(db, appointment.id, "+21611111111", parse_slot_id("amel-20270107-1000"))
    with pytest.raises(BookingError, match="taken"):
        reschedule(db, appointment.id, PHONE, parse_slot_id("amel-20270106-1000"))
    db.refresh(appointment)
    assert appointment.start_at == datetime(2027, 1, 5, 10)
    with pytest.raises(BookingError, match="taken"):
        make(db)                                        # a failed move keeps the original slot locked
    reschedule(db, appointment.id, PHONE, parse_slot_id("amel-20270107-1000"))
    make(db)                                            # the old slot is free again
    assert [a.start_at.day for a in find_by_phone(db, PHONE)] == [5, 7]


def test_cancel_needs_the_matching_phone(db):
    appointment = make(db)
    with pytest.raises(BookingError):
        cancel(db, appointment.id, "+21611111111")
    cancel(db, appointment.id, PHONE)
    assert find_by_phone(db, PHONE) == [] and db.scalar(select(func.count()).select_from(SlotLock)) == 0
    with pytest.raises(BookingError):
        cancel(db, appointment.id, PHONE)               # already cancelled
    make(db)


def test_late_change_flag(db):
    assert is_late_change(make(db, "amel-20270104-1500"))
    assert not is_late_change(make(db, "amel-20270106-1500"))


def test_seed_is_realistic_and_repeatable(db):
    assert reset_demo(db)
    count = db.scalar(select(func.count(Appointment.id)))
    assert count > 100
    assert free_slots(db, CLEANING, date(2027, 1, 5), date(2027, 1, 8))
    assert reset_demo(db)
    assert db.scalar(select(func.count(Appointment.id))) == count


@pytest.mark.parametrize(("text", "service"), [
    ("9addech el détartrage?", "detartrage"), ("I want a teeth cleaning", "detartrage"), ("نحب تنظيف أسنان", "detartrage"),
    ("I need braces", "ortho-consultation"), ("contrôle d'appareil", "ortho-controle"), ("root canal please", "devitalisation"),
    ("check-up for my child", "pediatrie"), ("bonjour", None),
])
def test_match_service(text, service):
    found = match_service(text)
    assert (found.id if found else None) == service
