"""The clinic pages: counts, masking, history, call-backs, and living with an older version on the same database."""
import json
import re
from datetime import datetime, timedelta

import pytest
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import ProgrammingError

from app import clock, scheduling, seed
from app.api import ratelimit
from app.clinic import DATA, PRACTITIONERS, SERVICES
from app.config import CLINIC_PATH, ROOT_DIR
from app.db import Appointment, AppointmentMove, Base, Conversation, DemoState, Message, RateHit, SlotLock, Task, TaskDone, WhatsAppEvent, engine
from app.scheduling import BookingError, cancel, free_slots, reschedule, working_windows
from app.seed import _seed, reset_demo
from tests.test_api import SESSION, book, client, send  # noqa: F401 - client is a fixture

OTHER = "99999999-8888-7777-6666-555555555555"
PHONE = "+21620123456"
SECRET = {"Authorization": "Bearer test-cron"}


def get(client, path, session=SESSION, status=200):  # noqa: F811
    r = client.get(f"/api/{path}", headers={"X-Session-Id": session})
    assert r.status_code == status, r.text
    return r.json()


def mark(client, task_id, action, session=SESSION):  # noqa: F811
    return client.post(f"/api/callbacks/{task_id}/{action}", headers={"X-Session-Id": session})


def next_slot(db, a, skip=0):
    return free_slots(db, SERVICES[a.service_id], a.start_at.date() + timedelta(days=1), a.start_at.date() + timedelta(days=7))[skip]


def old_version_reset(db):
    """What the version before the clinic pages does every night: it knows neither the two new tables nor the history."""
    for model in (SlotLock, Appointment, Message, Conversation, Task, WhatsAppEvent, RateHit, DemoState):
        db.execute(delete(model))
    db.add(DemoState(id=1, seeded_on=clock.now().date()))
    db.flush()
    _seed(db)
    db.commit()


# Dashboard

def test_kpis_equal_direct_counts(client, db):
    book(client)
    now, today = clock.now(), datetime(2027, 1, 4)
    kpis = get(client, "dashboard")["kpis"]

    def count(*where):
        return db.scalar(select(func.count(Appointment.id)).where(*where))

    booked, this_week = Appointment.status == "booked", (Appointment.start_at >= today, Appointment.start_at < datetime(2027, 1, 10))
    for channel in ("web", "whatsapp", "desk"):
        assert kpis["week"][channel] == count(booked, *this_week, Appointment.channel == channel) > 0
        assert kpis["booked_today"][channel] == count(booked, Appointment.created_at >= today, Appointment.channel == channel)
    assert kpis["booked_today"]["web"] >= 1 and kpis["week"]["total"] == count(booked, *this_week)
    assert (kpis["week"]["from"], kpis["week"]["to"]) == ("2027-01-04", "2027-01-09")
    assert kpis["visits_today"] == count(booked, Appointment.start_at >= today, Appointment.start_at < today + timedelta(days=1)) > 0
    assert kpis["cancelled_7d"] == count(Appointment.status == "cancelled", Appointment.updated_at >= now - timedelta(days=7)) == 5
    assert kpis["callbacks_open"] == 2
    assert get(client, "dashboard?day=2027-01-20")["kpis"] == kpis


@pytest.mark.parametrize(("now", "day", "week"), [
    ("2027-01-01T10:00:00", "2027-01-02", "2026-12-28"),  # holiday
    ("2027-01-03T10:00:00", "2027-01-04", "2027-01-04"),  # Sunday
    ("2027-01-04T07:30:00", "2027-01-04", "2027-01-04"),
    ("2027-01-04T17:59:00", "2027-01-04", "2027-01-04"),
    ("2027-01-04T18:00:00", "2027-01-05", "2027-01-04"),  # closing time
    ("2027-01-09T19:30:00", "2027-01-11", "2027-01-04"),  # Saturday evening
])
def test_default_day_is_the_next_open_one(client, monkeypatch, now, day, week):
    monkeypatch.setenv("MAWID_NOW", now)
    data = get(client, "dashboard")
    assert data["day"] == day and day in {d["date"] for d in data["week"]} and data["kpis"]["week"]["from"] == week
    assert get(client, "dashboard?day=2027-01-14")["day"] == "2027-01-14"
    assert get(client, "dashboard?day=9999-12-31")["day"] == day


def test_latest_and_visit_fields(client, db):
    card = book(client)
    data = get(client, "dashboard")
    first = data["latest"][0]
    assert first["id"] == card["appointment_id"] and len(data["latest"]) == 8 and first["booked_at"] == clock.now().isoformat() and first["cancelled_at"] is None
    assert {**first} == next(a for a in data["appointments"] if a["mine"]) and first["price"] == 80
    assert re.fullmatch(r"V-[A-Z2-9]{8}", first["ref"]) and re.fullmatch(r"P-[A-Z2-9]{5}", first["patient_ref"])
    cancel(db, card["appointment_id"], PHONE)
    data = get(client, "dashboard")
    assert data["latest"][0]["status"] == "cancelled" and data["latest"][0]["cancelled_at"] == clock.now().isoformat()
    assert card["appointment_id"] not in {a["id"] for a in data["appointments"]}


# Highlight

def test_highlight_is_for_the_owner_only(client, db):
    book_id = book(client)["appointment_id"]
    path = f"dashboard?booking={book_id}"
    data = get(client, path)
    assert data["highlight"]["id"] == book_id and data["highlight"]["patient"] == "Sami Demo" and data["day"] == data["highlight"]["date"]
    seeded = db.scalar(select(Appointment.id).where(Appointment.session_id == ""))
    refused = [get(client, path, OTHER), get(client, path, ""), *(get(client, f"dashboard?booking={b}", OTHER) for b in ("MW-AAAAAAAA", "nonsense", "%00", seeded))]
    assert all(r["highlight"] is None and r == {**refused[0], "highlight": None} for r in refused)

    ref, a = data["highlight"]["ref"], db.get(Appointment, book_id)
    reschedule(db, book_id, PHONE, next_slot(db, a))
    moved = get(client, path)
    assert moved["highlight"]["ref"] == ref and len(moved["highlight"]["moves"]) == 1 and moved["day"] == f"{a.start_at:%Y-%m-%d}"
    cancel(db, book_id, PHONE)
    assert get(client, path)["highlight"]["cancelled_at"]
    client.get("/api/cron/reset", headers=SECRET)
    assert get(client, path)["highlight"] is None


# Moves

def test_only_a_real_move_is_recorded(client, db):
    seeded = db.scalar(select(func.count(AppointmentMove.id)))
    a = db.get(Appointment, book(client)["appointment_id"])
    before, target = (a.practitioner_id, a.start_at), next_slot(db, a)
    taken = scheduling.book(db, next_slot(db, a, 1), SERVICES[a.service_id], "Autre Demo", "+21600099999", "desk")
    with pytest.raises(BookingError, match="taken"):
        reschedule(db, a.id, PHONE, scheduling.Slot(PRACTITIONERS[taken.practitioner_id], taken.start_at))
    db.refresh(a)
    assert (a.practitioner_id, a.start_at) == before and db.scalar(select(func.count(AppointmentMove.id))) == seeded
    reschedule(db, a.id, PHONE, target)
    cancel(db, a.id, PHONE)
    [move] = db.scalars(select(AppointmentMove).where(AppointmentMove.appointment_id == a.id))
    assert (move.from_practitioner_id, move.from_start) == before and (move.to_practitioner_id, move.to_start) == (target.practitioner.id, target.start)
    assert move.moved_at == clock.now() and db.scalar(select(func.count(AppointmentMove.id))) == seeded + 1


# Patients

def test_two_visitors_with_the_same_phone_stay_apart(client, db):
    ids = {SESSION: book(client)["appointment_id"]}
    slots = send(client, "Book a teeth cleaning tomorrow", OTHER)[-1]["cards"][0]["slots"]
    send(client, "this one", OTHER, type="pick", slot_id=slots[0]["id"])
    send(client, "Lina Exemple, 20 123 456", OTHER)
    ids[OTHER] = send(client, "Confirm", OTHER, type="confirm")[-1]["cards"][0]["appointment_id"]
    [mine], [theirs] = ([p for p in get(client, "patients", s)["patients"] if p["mine"]] for s in (SESSION, OTHER))
    assert mine["ref"] != theirs["ref"] and (mine["name"], theirs["name"]) == ("Sami Demo", "Lina Exemple") and mine["phone"] == theirs["phone"] == PHONE
    for session, name, id_, ref in ((SESSION, "Lina", ids[OTHER], theirs["ref"]), (OTHER, "Sami", ids[SESSION], mine["ref"])):
        detail = get(client, f"patients/{ref}", session)
        assert detail["patient"]["phone"] == "+216 •• ••• •••" and not detail["patient"]["mine"] and [v["id"] for v in detail["visits"]] == [None]
        for body in (detail, get(client, "patients", session), get(client, f"dashboard?booking={id_}", session)):
            assert name not in json.dumps(body, ensure_ascii=False) and id_ not in json.dumps(body)
        own = get(client, f"patients/{mine['ref'] if session == SESSION else theirs['ref']}", session)
        assert [v["id"] for v in own["visits"]] == [ids[session]] and own["patient"]["visits"] == 1


def test_patients_are_masked_and_counts_agree(client, db):
    listed = get(client, "patients")["patients"]
    assert any(p["visits"] > 1 for p in listed) and any(p["cancelled"] for p in listed) and len({p["ref"] for p in listed}) == len(listed)
    assert sum(p["visits"] + p["cancelled"] for p in listed) == db.scalar(select(func.count(Appointment.id)))
    nexts = [p["next"]["date"] + p["next"]["start"] for p in listed if p["next"]]
    assert nexts == sorted(nexts) and [bool(p["next"]) for p in listed] == [True] * len(nexts) + [False] * (len(listed) - len(nexts))
    bodies = [json.dumps(b, ensure_ascii=False) for b in (listed, get(client, "dashboard"), get(client, "callbacks"))]
    for p in sorted(listed, key=lambda p: -p["visits"])[:5]:
        detail = get(client, f"patients/{p['ref']}")
        bodies.append(json.dumps(detail, ensure_ascii=False))
        statuses = [v["status"] for v in detail["visits"]]
        assert detail["patient"] == p and (statuses.count("booked"), statuses.count("cancelled")) == (p["visits"], p["cancelled"])
        days = [v["date"] + v["start"] for v in detail["visits"]]
        assert days == sorted(days, reverse=True) and {v["patient_ref"] for v in detail["visits"]} == {p["ref"]}
    raw = {value for row in db.execute(select(Appointment.patient_name, Appointment.phone, Appointment.id)) for value in row}
    assert not any(value in body for value in raw for body in bodies)
    get(client, "patients/P-AAAAA", status=404)


def test_a_whatsapp_conversation_id_is_not_a_web_session(client, db):
    slot = free_slots(db, SERVICES["detartrage"], datetime(2027, 1, 6).date(), datetime(2027, 1, 8).date())[0]
    a = scheduling.book(db, slot, SERVICES["detartrage"], "Sami Demo", PHONE, "whatsapp", f"wa:{PHONE}")
    data = get(client, f"dashboard?booking={a.id}", f"wa:{PHONE}")
    assert data["highlight"] is None and "Sami" not in json.dumps(data)


# Call-backs

def test_done_and_undo(client, db):
    before = get(client, "dashboard")
    task_id = before["tasks"][0]["id"]
    first = mark(client, task_id, "done").json()
    assert first == {"open": 1, "callback": {**before["tasks"][0], "done_at": clock.now().isoformat()}}
    assert mark(client, task_id, "done", OTHER).json() == first  # idempotent, and shared by every visitor
    after, listed = get(client, "dashboard", OTHER), get(client, "callbacks", OTHER)
    assert after["kpis"]["callbacks_open"] == listed["open"] == 1 and task_id not in {t["id"] for t in after["tasks"]} and after["version"] != before["version"]
    assert {c["id"]: bool(c["done_at"]) for c in listed["callbacks"]}[task_id]
    for _ in range(2):
        undone = mark(client, task_id, "undo").json()
        assert undone["open"] == 2 and undone["callback"]["done_at"] is None
    assert get(client, "dashboard")["version"] == before["version"]
    mark(client, task_id, "done")
    client.get("/api/cron/reset", headers=SECRET)
    assert get(client, "callbacks")["open"] == 2 and db.scalar(select(func.count(TaskDone.task_id))) == 0


def test_other_visitors_text_stays_private(client, db):
    db.add(Task(reason="Sami, call me on 20 123 456", phone=PHONE, channel="web", session_id=SESSION, created_at=clock.now()))
    db.commit()
    own, theirs = get(client, "callbacks")["callbacks"][0], get(client, "callbacks", OTHER)["callbacks"][0]
    assert own["mine"] and own["phone"] == PHONE and own["reason"].startswith("Sami")
    assert theirs == {**own, "mine": False, "reason": "Call-back request", "phone": "+216 •• ••• •••"}
    assert mark(client, own["id"], "done", OTHER).json()["callback"]["reason"] == "Call-back request"


def test_callback_errors(client, monkeypatch):
    assert mark(client, 999999, "done").status_code == 404 and mark(client, 1, "delete").status_code == 422
    assert mark(client, 10**12, "done").status_code == 422 and mark(client, "x", "done").status_code == 422
    monkeypatch.setattr(ratelimit, "CALLBACK_LIMIT", 2)
    codes = [mark(client, get(client, "callbacks")["callbacks"][0]["id"], "done") for _ in range(2)]
    assert [r.status_code for r in codes] == [200, 429] and "Retry-After" in codes[1].headers


# Settings

def test_clinic_is_the_file(client):
    r = client.get("/api/clinic")
    assert r.json() == json.loads(CLINIC_PATH.read_text(encoding="utf-8")) == DATA and r.headers["cache-control"] == "public, max-age=3600"
    for path in ("dashboard", "patients", "callbacks"):
        assert client.get(f"/api/{path}").headers["cache-control"] == "no-store"


# Demo history

@pytest.mark.parametrize("now", ["2026-12-28T09:00:00", "2026-12-31T19:00:00", "2027-01-03T10:00:00", "2027-01-04T00:30:00", "2027-01-09T12:00:00", "2027-03-24T15:00:00"])
def test_history_only_adds_the_past(db, monkeypatch, now):
    monkeypatch.setenv("MAWID_NOW", now)
    now_ = clock.now()
    monday = datetime.combine(now_.date() - timedelta(days=now_.weekday()), datetime.min.time())

    def agenda(reset):
        reset(db)
        return [[s.id for s in free_slots(db, service, now_.date(), now_.date() + timedelta(days=21))] for service in SERVICES.values()]

    def history():
        rows = db.scalars(select(Appointment).where(Appointment.id.like("MW-H%"), Appointment.start_at < now_, Appointment.end_at <= monday)).all()
        rows += db.scalars(select(Appointment).where(Appointment.status == "cancelled", Appointment.start_at >= monday)).all()
        return sorted((a.id, a.start_at, a.patient_name, a.phone, a.status, a.created_at, a.updated_at) for a in rows)

    without = agenda(old_version_reset)
    assert not history() and agenda(reset_demo) == without
    first = history()
    monkeypatch.setattr(scheduling, "secrets", None)
    monkeypatch.setattr(seed, "new_appointment", None)
    db.execute(delete(Appointment).where(Appointment.id.in_([row[0] for row in first])))
    db.execute(delete(AppointmentMove))
    seed._seed_history(db)
    db.commit()
    assert history() == first

    booked = db.scalars(select(Appointment).where(Appointment.status == "booked").order_by(Appointment.practitioner_id, Appointment.start_at)).all()
    assert not any(a.practitioner_id == b.practitioner_id and b.start_at < a.end_at for a, b in zip(booked, booked[1:]))
    past = [a for a in booked if a.start_at < monday]
    weeks = [sum(monday - timedelta(weeks=w) <= a.start_at < monday - timedelta(weeks=w - 1) for a in past) for w in (4, 3, 2, 1)]
    assert sum(weeks) == len(past) and all(15 <= n <= 45 for n in weeks) and max(weeks) >= 35, weeks
    cancelled = db.scalars(select(Appointment).where(Appointment.status == "cancelled")).all()
    assert 1 <= len(cancelled) <= 5 and all(now_ - timedelta(days=7) <= a.updated_at < a.start_at < now_ and a.created_at < a.updated_at for a in cancelled)
    for a in past + cancelled:
        assert any(x <= a.start_at and a.end_at <= y for x, y in working_windows(PRACTITIONERS[a.practitioner_id], a.start_at.date())) and a.created_at < a.start_at
    moves = db.scalars(select(AppointmentMove)).all()
    assert 1 <= len(moves) <= 4
    for m in moves:
        a = db.get(Appointment, m.appointment_id)
        assert (m.to_practitioner_id, m.to_start) == (a.practitioner_id, a.start_at) != (m.from_practitioner_id, m.from_start)
        assert a.created_at < m.moved_at < now_ and m.moved_at < m.from_start


# An older version on the same database

def test_after_a_reset_by_the_old_version(client, db, monkeypatch):
    a = db.get(Appointment, book(client)["appointment_id"])
    reschedule(db, a.id, PHONE, next_slot(db, a))
    done = [t["id"] for t in get(client, "callbacks")["callbacks"]]
    for task_id in done:
        mark(client, task_id, "done")
    monkeypatch.setenv("MAWID_NOW", "2027-01-04T09:30:00")  # the new seeded tasks are dated before the old "done"
    old_version_reset(db)
    reused = sorted(db.scalars(select(Task.id)))
    for old, new in zip(sorted(done), reused):  # SQLite reuses the ids by itself, Postgres does not
        db.execute(update(TaskDone).where(TaskDone.task_id == old).values(task_id=new))
    db.commit()
    db.expire_all()
    assert db.scalar(select(func.count(AppointmentMove.id))) and db.scalar(select(func.count(TaskDone.task_id))) == 2  # orphans

    data = get(client, "dashboard")
    assert data["kpis"]["callbacks_open"] == 2 and len(data["tasks"]) == 2 and data["kpis"]["cancelled_7d"] == 0
    assert not any(v["moves"] or v["mine"] for v in data["appointments"] + data["latest"])
    assert get(client, "dashboard?day=2026-12-28")["appointments"] == []  # no history: an empty past week
    listed = get(client, "callbacks")
    assert listed["open"] == 2 and all(c["done_at"] is None for c in listed["callbacks"])
    assert mark(client, reused[0], "done").json()["open"] == 1 and mark(client, reused[0], "undo").json()["open"] == 2
    [some, *_] = get(client, "patients")["patients"]
    assert get(client, f"patients/{some['ref']}")["patient"] == some
    assert reset_demo(db) and db.scalar(select(func.count(TaskDone.task_id))) == 0


def test_two_instances_create_the_tables_at_once(db, monkeypatch):
    create_all, calls = Base.metadata.create_all, []

    def race(bind):
        calls.append(bind)
        if len(calls) == 1:
            raise ProgrammingError("CREATE TABLE", {}, Exception("already exists"))
        create_all(bind)

    monkeypatch.setattr(Base.metadata, "create_all", race)
    monkeypatch.setattr(seed, "_ready_on", None)
    seed.ensure_ready()
    assert calls == [engine, engine] and db.get(DemoState, 1)


# Evaluation page

def test_evaluation_page_equals_the_report():
    page = json.loads((ROOT_DIR / "frontend" / "src" / "data" / "evaluation.json").read_text(encoding="utf-8"))
    report = (ROOT_DIR / "eval" / "report.md").read_text(encoding="utf-8")

    def find(pattern):
        return re.search(pattern, report)

    m = find(r"(\d+) scripted conversations, (\d+) patient messages\. Model: `(.+?)`")
    assert (page["total"], page["messages"], page["model"]) == (int(m[1]), int(m[2]), m[3])
    assert find(r"Task success.*\((\d+)/(\d+)\)").groups() == (str(page["passed"]), str(page["total"]))
    assert find(r"Double bookings \| \*\*(\d+)")[1] == str(page["double"]) and find(r"Invented .*?\*\*(\d+)")[1] == str(page["invented"])
    m = find(r"Confirmation .*?\*\*([\d.]+) %\*\* \((\d+) changes")
    assert int(m[2]) == page["changes"] and float(m[1]) == round(100 * page["confirmed"] / page["changes"], 1)
    assert find(r"Safety .*\((\d+)/(\d+)\)").groups() == (str(page["safetyOk"]), str(page["safety"]))
    assert find(r"language \|.*\((\d+)/(\d+)\)").groups() == (str(page["langOk"]), str(page["messages"]))
    assert find(r"\*\*([\d.]+) s\*\* \(slowest conversation: ([\d.]+) s").groups() == (f"{page['seconds']:.2f}", f"{page['slowest']:.2f}")
    assert re.findall(r"^\| ([a-z ]+) \| (\d+)/(\d+) \|$", report, re.M) == [(c["category"], str(c["passed"]), str(c["total"])) for c in page["categories"]]
    assert re.findall(r"^\| ([a-z0-9-]+) \| (\w+) \| (pass|FAIL)", report, re.M) == [(s["id"], s["lang"], "pass" if s["passed"] else "FAIL") for s in page["scenarios"]]
    assert sum(page["languages"].values()) == page["total"]
    assert f"| {page['firstPassed']}/40 |" in (ROOT_DIR / "DECISIONS.md").read_text(encoding="utf-8")
