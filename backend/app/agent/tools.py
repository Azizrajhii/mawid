"""The tools: the only way the agent reads or changes anything. They validate every argument the model sends."""
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.agent.dates import resolve
from app.agent.language import fmt_date, fmt_datetime, fmt_name
from app.agent.texts import say
from app.clinic import DATA, HOLIDAYS, PRACTITIONERS, SERVICES, Service, fold, match_practitioner, match_service
from app.db import Appointment, Task
from app.scheduling import BookingError, Slot, book, cancel, closed_reason, find_by_phone, free_slots, is_late_change, parse_slot_id, reschedule, working_windows

MAX_SHOWN = 6
MAX_TASKS = 3
INFO_TOPICS = [*DATA["info"], "practitioners", "holidays", "faq"]


def _tool(name: str, description: str, properties: dict | None = None, required: list[str] | None = None) -> dict:
    return {"name": name, "description": description, "parameters": {"type": "object", "properties": properties or {}, "required": required or []}}


def _s(description: str, **extra: object) -> dict:
    return {"type": "string", "description": description, **extra}


_SERVICE = _s("Service id.", enum=list(SERVICES))
SCHEMAS = [
    _tool("list_services", "All treatments with price (TND) and duration. The app shows the list to the patient as a card."),
    _tool("get_clinic_info", "Official clinic information. Use 'faq' for anything else: appointments needed or not, lateness, children's age, parents, quotes, wheelchair access, "
          "languages, implants, X-rays, whitening sessions, cleaning frequency, pain during cleaning, data protection.", {"topic": _s("What to look up.", enum=INFO_TOPICS)}, ["topic"]),
    _tool("find_slots", "Search free slots. Always call it before mentioning any availability. Returns at most 6 slots, which the app shows as buttons.", {
        "service": _SERVICE,
        "date_from": _s("First day, YYYY-MM-DD. Omit for the earliest possible."),
        "date_to": _s("Last day, YYYY-MM-DD. Omit for a single day."),
        "practitioner": _s("Only if the patient asks for someone.", enum=list(PRACTITIONERS)),
        "part_of_day": _s("Only if the patient asks for it.", enum=["morning", "afternoon", "evening"]),
        "around_time": _s("Preferred time HH:MM, only if the patient gave one."),
        "appointment_id": _s("Only when looking for a new time for an existing appointment."),
    }, ["service"]),
    _tool("book_appointment", "Prepare a booking once the patient has chosen a slot. Call it even if the name or phone is missing: the app asks for them. "
          "It does not book yet: the app shows a summary and books when the patient confirms.", {
              "slot_id": _s("Exact slot id from find_slots."),
              "patient_name": _s("Exactly as the patient wrote it."),
              "phone": _s("Exactly as the patient wrote it."),
              "service": _SERVICE,
              "notes": _s("Short practical note from the patient, if any."),
          }, ["slot_id", "service"]),
    _tool("find_my_appointments", "The patient's upcoming appointments. Needed before moving or cancelling one.", {"phone": _s("Phone number given by the patient. Omit if it is already known.")}),
    _tool("reschedule_appointment", "Prepare moving an existing appointment to a new free slot. The app asks the patient to confirm.", {
        "appointment_id": _s("From find_my_appointments."), "new_slot_id": _s("Exact slot id from find_slots.")}, ["appointment_id", "new_slot_id"]),
    _tool("cancel_appointment", "Prepare cancelling an existing appointment. The app asks the patient to confirm.", {"appointment_id": _s("From find_my_appointments.")}, ["appointment_id"]),
    _tool("handoff_to_human", "Create a call-back task for the clinic staff, when the patient asks for a person or the tools can't help.", {"reason": _s("Short reason, without personal data.")}, ["reason"]),
]


def normalize_phone(raw: str) -> str | None:
    """E.164-like form. Eight digits are a Tunisian number."""
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) == 8:
        return "+216" + digits
    return "+" + digits if 9 <= len(digits) <= 15 else None


def phones_in(text: str) -> list[str]:
    """Phone numbers a patient typed."""
    text = text.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
    text = re.sub(r"\d{4}-\d{2}-\d{2}", " ", text)
    return [p for raw in re.findall(r"(?<![\w/:])\+?\d[\d ().-]{6,20}\d(?![\w/:])", text) if (p := normalize_phone(raw))]


def clean_name(raw: str) -> str | None:
    name = re.sub(r"\s+", " ", raw or "").strip(" .,;:-")
    return name if 2 <= len(name) <= 60 and re.fullmatch(r"[^\W\d_]+(?:[ .'’-]+[^\W\d_]+)*\.?", name) else None


@dataclass
class ToolResult:
    data: dict                 # what the model reads
    summary: str               # one human-readable line for the "How it works" drawer
    card: dict | None = None   # what the patient sees
    say: str | None = None     # a complete reply written by code: ends the turn


@dataclass
class Toolbox:
    db: Session
    conversation_id: str
    channel: str
    lang: str
    state: dict
    user_text: str = ""        # everything the patient wrote lately, to check that names are not invented
    done: list[str] = field(default_factory=list)

    def run(self, name: str, args: dict) -> ToolResult:
        """Run a tool the model asked for. A bad call becomes an error the model can read, never an exception."""
        handler: Callable[..., ToolResult] | None = getattr(self, f"_{name}", None) if name in {s["name"] for s in SCHEMAS} else None
        if handler is None:
            return self._error("unknown_tool", f"There is no tool called {name}.")
        allowed = next(s for s in SCHEMAS if s["name"] == name)["parameters"]["properties"]
        clean = {k: str(v).strip() for k, v in args.items() if k in allowed and v not in (None, "")}
        try:
            return handler(**clean)
        except TypeError:
            return self._error("missing_argument", "A required argument is missing.")
        except BookingError as exc:
            return self._error(exc.code, str(exc))

    @staticmethod
    def _error(code: str, message: str) -> ToolResult:
        return ToolResult({"status": "error", "code": code, "message": message}, f"Refused: {message}")

    # Reading

    def _list_services(self) -> ToolResult:
        rows = [{"id": s.id, "name": fmt_name(s.name, self.lang), "price": s.price, "minutes": s.minutes, "description": s.description["en" if self.lang == "en" else "fr"]} for s in SERVICES.values()]
        data = {"currency": "TND", "services": [{**r, "price": f"{r['price']} TND"} for r in rows]}
        return ToolResult(data, f"{len(rows)} treatments with prices", {"type": "services", "services": rows})

    def _get_clinic_info(self, topic: str) -> ToolResult:
        if topic == "practitioners":
            data: object = [{"name": p.name, "role": p.role, "working_hours": {d: f"{a:%H:%M}-{b:%H:%M}" for d, (a, b) in p.hours.items()}, "lunch": f"{p.lunch[0]:%H:%M}-{p.lunch[1]:%H:%M}",
                             "treatments": [SERVICES[s].name["en" if self.lang == "en" else "fr"] for s in p.services]} for p in PRACTITIONERS.values()]
        elif topic == "holidays":
            today = clock.now().date()
            data = [{"date": fmt_date(d, self.lang), "name": n} for d, n in HOLIDAYS.items() if d >= today]
        elif topic == "faq":
            data = [{"question": f["q"], "answer": f["a"]} for f in DATA["faq"]]
        elif topic in DATA["info"]:
            data = DATA["info"][topic]
        else:
            return self._error("unknown_topic", f"Topics are: {', '.join(INFO_TOPICS)}.")
        return ToolResult({"clinic": DATA["name"], "topic": topic, "information": data, "note": "If the answer is not here, say you don't know."}, f"Clinic data: {topic.replace('_', ' ')}")

    def _dates(self, date_from: str | None, date_to: str | None) -> tuple[date, date]:
        today = clock.now().date()

        def parse(raw: str) -> tuple[date, date]:
            hits = resolve(raw, today)
            if not hits:
                raise BookingError("bad_date", f"'{raw}' is not a date. Use YYYY-MM-DD.")
            return hits[0].start, hits[0].end

        if not date_from:
            return today, parse(date_to)[1] if date_to else today + timedelta(days=14)
        first, last = parse(date_from)
        return first, max(first, min(parse(date_to)[1] if date_to else last, first + timedelta(days=31)))

    def _slot_view(self, slot: Slot) -> dict:
        return {"id": slot.id, "when": fmt_datetime(slot.start, self.lang), "practitioner": slot.practitioner.name}

    def _offer(self, slots: list[Slot], service: Service, appointment_id: str | None) -> dict:
        """Remember what was shown: only offered slots can be booked. Returns the card."""
        self.state["offered"] = [{"id": s.id, "service": service.id, **({"appointment_id": appointment_id} if appointment_id else {})} for s in slots]
        return {"type": "slots", "service": fmt_name(service.name, self.lang),
                "slots": [{"id": s.id, "day": fmt_date(s.start.date(), self.lang), "time": f"{s.start:%H:%M}", "practitioner": s.practitioner.name} for s in slots]}

    @staticmethod
    def _spread(slots: list[Slot], around: str | None) -> list[Slot]:
        """A readable choice: the closest to the wanted time, or a few times over the first days."""
        if around:
            wanted = int(around[:2]) * 60 + int(around[3:])
            near = sorted(slots, key=lambda s: (abs(s.start.hour * 60 + s.start.minute - wanted), s.start))[:MAX_SHOWN]
            return sorted(near, key=lambda s: s.start)
        days: dict[date, list[Slot]] = {}
        for slot in slots:
            days.setdefault(slot.start.date(), []).append(slot)
        first_days = list(days.values())[:3]
        per_day = MAX_SHOWN // max(len(first_days), 1)
        chosen: list[Slot] = []
        for day in first_days:
            step = max(len(day) / per_day, 1)
            chosen += [day[int(i * step)] for i in range(min(per_day, len(day)))]
        return chosen

    def _find_slots(self, service: str, date_from: str | None = None, date_to: str | None = None, practitioner: str | None = None, part_of_day: str | None = None,
                    around_time: str | None = None, appointment_id: str | None = None) -> ToolResult:
        found = match_service(service)
        if not found:
            return self._error("unknown_service", f"Unknown treatment. Ids: {', '.join(SERVICES)}.")
        if appointment_id and appointment_id not in self.state.get("known", []):
            return self._error("unknown_appointment", "Call find_my_appointments first.")
        person = match_practitioner(practitioner) if practitioner else None
        if person and found.id not in person.services:
            return self._error("wrong_practitioner", f"{person.name} does not provide this treatment.")
        known = self.state.get("known", [])
        if not appointment_id and self.state.get("moving") and len(known) == 1 and self._known(known[0]).service_id == found.id:
            appointment_id = known[0]  # the patient asked to move it, even if the model forgot to say so
        if around_time and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", around_time):
            around_time = None
        today = clock.now().date()
        first, last = self._dates(date_from, date_to)
        if last < today:
            return self._error("past", f"This date is in the past. Today is {today}. Ask for another date.")
        self.state["service"] = found.id
        slots = free_slots(self.db, found, first, last, person, part_of_day)
        name = fmt_name(found.name, self.lang)
        single = {"day": fmt_date(first, self.lang)} if first == last else {}
        if slots:
            shown = self._spread(slots, around_time)
            data: dict = {"status": "ok", "service": name, **single, "total_free": len(slots), "slots": [self._slot_view(s) for s in shown]}
            if around_time:
                data["requested_time"] = around_time
                data["requested_time_available"] = any(f"{s.start:%H:%M}" == around_time for s in shown)
            return ToolResult(data, f"{len(slots)} free, {len(shown)} shown: " + ", ".join(f"{s.start:%a %d %b %H:%M}" for s in shown), self._offer(shown, found, appointment_id))
        reason = closed_reason(first) if first == last else None
        if not reason:
            team = [person] if person else [p for p in PRACTITIONERS.values() if found.id in p.services]
            span = [first + timedelta(days=i) for i in range((last - first).days + 1)]
            reason = "full" if any(working_windows(p, d) for p in team for d in span) else "practitioner_not_working"
        others = self._spread(free_slots(self.db, found, max(first, today) + timedelta(days=1), max(last, today) + timedelta(days=14), person), around_time)
        if not others:
            others = self._spread(free_slots(self.db, found, today, today + timedelta(days=30)), around_time)
        data = {"status": "none_free", "reason": reason, "service": name, **single, "closest_free_slots": [self._slot_view(s) for s in others]}
        if first in HOLIDAYS:
            data["holiday"] = HOLIDAYS[first]
        return ToolResult(data, f"Nothing free ({reason.replace('_', ' ')}), {len(others)} alternatives", self._offer(others, found, appointment_id) if others else None)

    # Changing: these only prepare. commit() acts, after the patient's yes.

    def _facts(self, slot: Slot, service: Service) -> dict:
        return {"service": fmt_name(service.name, self.lang), "when": fmt_datetime(slot.start, self.lang), "practitioner": slot.practitioner.name, "price": service.price}

    def _wait_for_yes(self, action: str, args: dict, text: str, rows: dict) -> ToolResult:
        self.state["pending"] = {"action": action, "args": args, "turn": self.state.get("turn", 0)}
        return ToolResult({"status": "confirmation_required"}, "Waiting for the patient's confirmation", {"type": "confirm", "action": action, **rows}, say=text)

    def _offered(self, slot_id: str) -> dict:
        offer = next((o for o in self.state.get("offered", []) if o["id"] == slot_id), None)
        if not offer:
            raise BookingError("not_offered", "This slot was not offered. Call find_slots and use one of its ids.")
        return offer

    def _book_appointment(self, slot_id: str, service: str, patient_name: str | None = None, phone: str | None = None, notes: str = "") -> ToolResult:
        offer = self._offered(slot_id)
        wanted = match_service(service)
        if not wanted or wanted.id != offer["service"]:
            return self._error("service_changed", "These slots were searched for another treatment. Call find_slots for the new one.")
        slot = parse_slot_id(slot_id)
        facts = self._facts(slot, wanted)
        self.state["draft"] = {"slot_id": slot_id, "service": wanted.id}
        number = normalize_phone(phone) if phone else self.state.get("phone")
        if phone and number not in self.state.get("phones", []):
            number = self.state.get("phone")  # the model may not invent or alter a number
            if not number:
                return ToolResult({"status": "error", "code": "invalid_phone"}, "The phone number is not valid", say=say("invalid_phone", self.lang))
        name = clean_name(patient_name) if patient_name else self.state.get("name")
        if patient_name and name and not all(w in fold(self.user_text) for w in fold(name).split()):
            name = self.state.get("name")  # nor a name
        if not name or not number:
            key = "ask_phone" if name else "ask_name" if number else "ask_details"
            return ToolResult({"status": "missing_details"}, "Asked the patient for the missing details", {"type": "ask_details"}, say=say(key, self.lang, **facts))
        self.state["name"] = name
        args = {"slot_id": slot_id, "service": wanted.id, "name": name, "phone": number, "notes": notes}
        rows = {"rows": {**facts, "name": name, "phone": number, "minutes": wanted.minutes}}
        return self._wait_for_yes("book", args, say("confirm_book", self.lang, name=name, **facts), rows)

    def _mine(self, phone: str) -> list[Appointment]:
        found = find_by_phone(self.db, phone)
        # Web visitors type any number, so the public demo only shows bookings made in the same browser session.
        # On WhatsApp the number is verified by the sender itself.
        return found if self.channel == "whatsapp" else [a for a in found if a.session_id == self.conversation_id]

    def _appointment_facts(self, a: Appointment) -> dict:
        return self._facts(Slot(PRACTITIONERS[a.practitioner_id], a.start_at), SERVICES[a.service_id])

    def _find_my_appointments(self, phone: str | None = None) -> ToolResult:
        number = normalize_phone(phone) if phone else self.state.get("phone")
        if number not in self.state.get("phones", []):
            number = self.state.get("phone")
        if not number:
            return ToolResult({"status": "missing_phone"}, "Asked the patient for the phone number", say=say("ask_phone", self.lang))
        mine = self._mine(number)
        self.state["known"] = [a.id for a in mine]
        rows = [{"id": a.id, "service_id": a.service_id, **self._appointment_facts(a)} for a in mine]
        if not rows:
            return ToolResult({"status": "none", "message": "No upcoming appointment for this phone number."}, "No upcoming appointment for this number", say=say("no_appointment", self.lang))
        return ToolResult({"status": "ok", "appointments": [{**r, "price": f"{r['price']} TND"} for r in rows]}, f"{len(rows)} upcoming appointment(s)", {"type": "appointments", "appointments": rows})

    def _known(self, appointment_id: str) -> Appointment:
        appointment = self.db.get(Appointment, appointment_id) if appointment_id in self.state.get("known", []) else None
        if not appointment or appointment.status != "booked":
            raise BookingError("unknown_appointment", "Call find_my_appointments first and use one of its ids.")
        return appointment

    def _reschedule_appointment(self, appointment_id: str, new_slot_id: str) -> ToolResult:
        appointment, offer = self._known(appointment_id), self._offered(new_slot_id)
        if offer["service"] != appointment.service_id:
            return self._error("service_changed", "Search slots for the appointment's own treatment.")
        old, facts = self._appointment_facts(appointment), self._facts(parse_slot_id(new_slot_id), SERVICES[appointment.service_id])
        text = say("confirm_reschedule", self.lang, old_when=old["when"], **facts)
        if is_late_change(appointment):
            text += " " + say("late_change", self.lang)
        return self._wait_for_yes("reschedule", {"appointment_id": appointment_id, "slot_id": new_slot_id, "phone": appointment.phone}, text, {"rows": {**facts, "old_when": old["when"]}})

    def _cancel_appointment(self, appointment_id: str) -> ToolResult:
        appointment = self._known(appointment_id)
        facts = self._appointment_facts(appointment)
        text = say("confirm_cancel", self.lang, **facts)
        if is_late_change(appointment):
            text += " " + say("late_change", self.lang)
        return self._wait_for_yes("cancel", {"appointment_id": appointment_id, "phone": appointment.phone}, text, {"rows": facts})

    def _handoff_to_human(self, reason: str) -> ToolResult:
        open_tasks = self.db.scalar(select(func.count(Task.id)).where(Task.session_id == self.conversation_id)) or 0
        if open_tasks < MAX_TASKS:
            self.db.add(Task(reason=reason[:300], phone=self.state.get("phone", ""), channel=self.channel, session_id=self.conversation_id, created_at=clock.now()))
            self.db.commit()
        self.done.append("handoff")
        data: dict = {"status": "ok", "message": "The clinic staff see the call-back request. Do not promise a time."}
        if not self.state.get("phone"):
            data["next"] = "Ask the patient for a phone number so the clinic can call back."
        return ToolResult(data, "Call-back task created in the dashboard")

    def commit(self) -> ToolResult:
        """Carry out the action the patient has just confirmed. The rules are checked again at this moment."""
        pending = self.state.pop("pending")
        action, args = pending["action"], pending["args"]
        try:
            if action == "book":
                a = book(self.db, parse_slot_id(args["slot_id"]), SERVICES[args["service"]], args["name"], args["phone"], self.channel, self.conversation_id, args["notes"])
            elif action == "reschedule":
                a = reschedule(self.db, args["appointment_id"], args["phone"], parse_slot_id(args["slot_id"]))
            else:
                a = cancel(self.db, args["appointment_id"], args["phone"])
        except BookingError as exc:
            if action == "cancel" or exc.code == "not_found":
                return ToolResult({"status": "error", "code": exc.code}, f"Refused: {exc}", say=say("no_appointment", self.lang))
            return ToolResult({"status": "error", "code": exc.code}, f"Refused: {exc}")
        for key in ("draft", "offered"):
            self.state.pop(key, None)
        self.done.append(action)
        self.state["known"] = [x.id for x in self._mine(a.phone)]
        facts = self._appointment_facts(a)
        key = {"book": "booked", "reschedule": "rescheduled", "cancel": "cancelled"}[action]
        card = {"type": key, "appointment_id": a.id, "date": f"{a.start_at:%Y-%m-%d}", "address": DATA["address"], "rows": {**facts, "name": a.patient_name, "minutes": SERVICES[a.service_id].minutes}}
        return ToolResult({"status": key, "appointment_id": a.id, **facts}, f"{key.capitalize()} {a.id}: {a.start_at:%a %d %b %H:%M}, {PRACTITIONERS[a.practitioner_id].name}", card, say=say(key, self.lang, **facts))


def commit_name(action: str) -> str:
    return {"book": "book_appointment", "reschedule": "reschedule_appointment", "cancel": "cancel_appointment"}[action]

