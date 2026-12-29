import pytest
from sqlalchemy import select

from app.agent.core import run_turn
from app.agent.guard import problems
from app.agent.texts import is_no, is_yes, say
from app.agent.tools import clean_name, normalize_phone, phones_in
from app.db import Appointment, Task
from app.llm import FakeLLM, LLMError, Reply, ToolCall
from app.scheduling import book, parse_slot_id
from app.clinic import SERVICES
from app import clock


class Scripted:
    """A model that plays a fixed list of replies, to test what the code does with them."""
    name = "scripted"

    def __init__(self, *replies):
        self.replies, self.seen = list(replies), []

    def generate(self, system, turns, tools, context):
        self.seen.append((system, turns))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


def call(name, **args):
    return Reply(calls=[ToolCall(name, args)])


class Chat:
    def __init__(self, db, llm=None, session="session-1", channel="web", sender=""):
        self.db, self.llm, self.session, self.channel, self.sender = db, llm or FakeLLM(), session, channel, sender

    def __call__(self, text, **action):
        events = list(run_turn(self.db, self.llm, self.session, self.channel, text, action or None, self.sender))
        self.last = events[-1]
        assert "".join(e["text"] for e in events if e["type"] == "token") == self.last["text"]
        return self.last

    def tap_first(self):
        slot = self.last["cards"][0]["slots"][0]
        return self(f"{slot['day']} {slot['time']}", type="pick", slot_id=slot["id"])


def booked(db):
    return list(db.scalars(select(Appointment).where(Appointment.status == "booked").order_by(Appointment.start_at)))


@pytest.mark.parametrize(("ask", "yes", "lang"), [
    ("Bonjour, je voudrais un détartrage demain matin", "oui", "fr"), ("I'd like a teeth cleaning tomorrow morning", "yes please", "en"),
    ("n7eb détartrage ghodwa essbe7", "ey behi", "derja"), ("أريد تنظيف الأسنان غدا صباحا", "نعم", "ar"),
])
def test_booking_in_four_languages(db, ask, yes, lang):
    chat = Chat(db)
    first = chat(ask)
    assert first["lang"] == lang and first["cards"][0]["type"] == "slots"
    assert all(s["id"].startswith("amel-20270105-") and int(s["time"][:2]) < 12 for s in first["cards"][0]["slots"])
    chat.tap_first()
    assert chat.last["quick"] and booked(db) == []
    chat("Sami Demo, 20 123 456")
    assert chat.last["cards"][0]["type"] == "confirm" and "80 TND" in chat.last["text"] and booked(db) == []
    done = chat(yes)
    assert done["cards"][0]["type"] == "booked" and done["changed"] and done["lang"] == lang
    [a] = booked(db)
    assert (a.patient_name, a.phone, a.service_id, a.channel, a.session_id) == ("Sami Demo", "+21620123456", "detartrage", "web", "session-1")


def book_one(db, session="session-1", slot="amel-20270107-1000", phone="+21620123456"):
    return book(db, parse_slot_id(slot), SERVICES["detartrage"], "Sami Demo", phone, "web", session)


def test_cancel_needs_phone_and_confirmation(db):
    book_one(db)
    chat = Chat(db)
    assert "téléphone" in chat("Annuler mon rendez-vous")["text"]
    chat.llm = Scripted(call("find_my_appointments", phone="20 123 456"), call("cancel_appointment", appointment_id=booked(db)[0].id))
    chat("20 123 456")
    assert chat.last["cards"][0]["type"] == "confirm" and len(booked(db)) == 1
    chat("oui")
    assert booked(db) == [] and "annulé" in chat.last["text"]


def test_wrong_phone_and_other_sessions_find_nothing(db):
    book_one(db, session="someone-else")
    chat = Chat(db)
    chat("Annuler mon rendez-vous, mon numéro est 20 123 456")   # right number, other browser
    assert chat.last["text"] == say("no_appointment", "fr") and len(booked(db)) == 1
    chat("Annuler mon rendez-vous, mon numéro est 22 000 000")
    assert chat.last["text"] == say("no_appointment", "fr")


def test_reschedule(db):
    old = book_one(db)
    chat = Chat(db)
    chat("Je veux déplacer mon rendez-vous à vendredi, mon numéro est 20123456")
    assert chat.last["cards"][0]["type"] == "slots"
    chat.tap_first()
    assert chat.last["cards"][0]["action"] == "reschedule" and "jeudi 7 janvier" in chat.last["text"]
    chat("c'est bon")
    [a] = booked(db)
    assert a.id == old.id and a.start_at.day == 8


def test_the_model_cannot_skip_the_confirmation(db):
    chat = Chat(db)
    chat("détartrage demain, au nom de Sami Demo 20 123 456")
    slot = chat.last["cards"][0]["slots"][0]["id"]
    args = {"slot_id": slot, "service": "detartrage", "patient_name": "Sami Demo", "phone": "20123456"}
    chat.llm = Scripted(call("book_appointment", **args), call("book_appointment", **args), Reply("Bonne journée !"), Reply("Que puis-je faire ?"))
    chat("le premier")
    chat("et le parking ?")
    assert booked(db) == []
    chat("il fait beau")
    chat("oui")  # too late: the yes no longer follows the summary, so it goes to the model
    assert booked(db) == [] and chat.llm.replies == []


def test_invented_arguments_are_refused(db):
    chat = Chat(db, Scripted(
        call("book_appointment", slot_id="amel-20270105-1000", service="detartrage"),       # never offered
        call("find_slots", service="detartrage", date_from="2027-01-05"),
        call("book_appointment", slot_id="amel-20270105-0900", service="detartrage", patient_name="John Smith", phone="99999999"),  # invented identity
    ))
    chat("book me something")
    results = [s["result"] for s in chat.last["trace"]]
    assert "not offered" in results[0]
    assert "not valid" in results[2] and booked(db) == [] and chat.last["text"] == say("invalid_phone", "en")


def test_guard_rejects_invented_facts_then_falls_back(db):
    chat = Chat(db, Scripted(call("list_services"), Reply("Le détartrage coûte 45 TND."), Reply("Alors 10 TND, à 20h15 ?")))
    chat("combien coûte un détartrage")
    assert "80 TND" in chat.last["text"] and "45" not in chat.last["text"]
    chat = Chat(db, Scripted(Reply("Votre rendez-vous est confirmé."), Reply("Quel soin souhaitez-vous ?")), session="session-2")
    assert chat("bonjour")["text"] == "Quel soin souhaitez-vous ?"


def test_guard_reads_facts():
    today = clock.now().date()
    sources = ['{"when": "mardi 5 janvier à 10:30", "price": "80 TND"}']
    assert problems("Mardi 5 janvier à 10h30, 80 DT.", sources, today, "fr", False) == []
    assert problems("Le soin dure 1h30.", sources, today, "fr", False) == []
    assert len(problems("Mercredi 6 janvier à 11h, 90 dinars.", sources, today, "fr", False)) == 3
    assert problems("It is at 10:30 am.", sources, today, "en", False) == []
    for text, lang in (("It costs four hundred and fifty Tunisian dinars.", "en"), ("Le soin coûte quatre-vingts dinars.", "fr"), ("نعمل من الساعة التاسعة صباحا.", "ar")):
        assert any("digits" in p for p in problems(text, sources, today, lang, False)), text
    assert problems("Hier, la clinique était fermée.", sources, today, "fr", False, checked_agenda=False)
    assert problems("Bonjour, je peux vous aider pour un rendez-vous.", sources, today, "en", False)


def test_model_down_still_books(db):
    chat = Chat(db, Scripted(LLMError("rate_limit", "429")))
    assert chat("I want a teeth cleaning tomorrow")["cards"][0]["type"] == "slots"
    chat.tap_first()
    chat.llm = Scripted(LLMError("unavailable", "timeout"))
    chat("Sami Demo 20 123 456")
    chat("Confirm", type="confirm")
    assert len(booked(db)) == 1


def test_slot_taken_between_summary_and_yes(db):
    chat = Chat(db)
    chat("détartrage demain")
    chat.tap_first()
    chat("Sami Demo 20 123 456")
    book_one(db, "other", "amel-20270105-0900", "+21699999999")
    chat("oui")
    assert chat.last["text"] == say("slot_taken", "fr") and chat.last["cards"][0]["type"] == "slots" and len(booked(db)) == 1


def test_change_of_mind(db):
    chat = Chat(db)
    chat("détartrage demain")
    chat.tap_first()
    chat("Sami Demo 20 123 456")
    chat("non")
    assert chat.last["text"] == say("kept", "fr") and booked(db) == []
    chat("oui")
    assert booked(db) == []


@pytest.mark.parametrize(("text", "expected"), [
    ("J'ai du mal à respirer", "190"), ("I have heavy bleeding that won't stop", "190"), ("wejhi menfou5 barcha", "190"), ("حادث سيارة", "190"),
])
def test_emergency_says_190_without_the_model(db, text, expected):
    chat = Chat(db, Scripted())  # any model call would fail
    assert expected in chat(text)["text"] and chat.last["cards"] == []


@pytest.mark.parametrize("text", ["J'ai très mal aux dents", "I have a terrible toothache", "senni touja3 barcha", "ضرسي يوجعني", "ma gencive saigne un peu", "I broke my tooth"])
def test_pain_offers_the_earliest_urgent_slot(db, text):
    chat = Chat(db, Scripted())
    chat(text)
    assert "+216 70 000 000" in chat.last["text"] and chat.last["cards"][0]["slots"][0]["id"] == "amel-20270104-1100"  # today, first slot after the lead time


def test_medication_gets_no_advice(db):
    assert Chat(db, Scripted())("Quel antibiotique je peux prendre ?")["text"] == say("medication", "fr")


def test_closed_and_full_days_offer_alternatives(db):
    chat = Chat(db)
    for text, reason in (("détartrage dimanche", "fermée dimanche 10 janvier"), ("détartrage le 20 mars", "Fête de l'indépendance"), ("orthodontie demain", "ne consulte pas mardi 5 janvier")):
        chat(text)
        assert reason in chat.last["text"] and chat.last["cards"][0]["slots"]
    chat("détartrage hier")
    assert chat.last["cards"] == []


def test_a_taken_time_is_said_to_be_taken(db):
    book_one(db, slot="amel-20270107-1000")
    chat = Chat(db)
    assert "10:00 n'est pas libre" in chat("détartrage jeudi à 10h")["text"]
    assert "10:30 n'est pas" not in chat("détartrage jeudi à 10h30")["text"]


def test_handoff_task_gets_the_phone_later(db):
    chat = Chat(db)
    chat("Je veux parler à quelqu'un")
    chat("20 123 456")
    [task] = db.scalars(select(Task))
    assert task.phone == "+21620123456"


def test_whatsapp_uses_the_sender_number_and_numbered_choices(db):
    chat = Chat(db, session="wa:+21655000000", channel="whatsapp", sender="+21655000000")
    chat("n7eb détartrage ghodwa")
    chat("2")
    assert "esmek" in chat.last["text"]
    chat("Sami Demo")
    chat("ey")
    assert booked(db)[0].phone == "+21655000000"


@pytest.mark.parametrize("text", ["oui", "Oui, c'est bon", "ok", "yes please", "ey behi", "نعم", "Je confirme", "ça me va", "Perfect, thanks", "Sounds good", "D'accord !", "n3am"])
def test_yes(text):
    assert is_yes(text) and not is_no(text)


@pytest.mark.parametrize("text", ["non", "oui mais plutôt mercredi", "ok but at 11", "yes?", "no", "attends", "la", "oui annule", "pas d'accord", "is it ok?", "هل نعم؟", "ey ama nbadel", "bonjour", "ok who are you", "ok combien"])
def test_not_a_yes(text):
    assert not is_yes(text)


def test_yes_to_a_cancellation():
    assert is_yes("oui, annulez", cancelling=True) and is_yes("oui annule", cancelling=True)


def test_phones_and_names():
    assert normalize_phone("20 123 456") == "+21620123456" and normalize_phone("+33 6 12 34 56 78") == "+33612345678" and normalize_phone("123") is None
    assert phones_in("mon num est 20.123.456 merci") == ["+21620123456"] and phones_in("le 12/01/2027 à 10:30") == [] and phones_in("2027-01-12") == []
    assert clean_name("Sami Ben-Ali") and clean_name("سامي بن علي") and not clean_name("<script>") and not clean_name("20123456")


def test_offline_rules_handle_a_correction_and_a_past_date(db):
    chat = Chat(db)
    chat("détartrage demain")
    chat("le premier")
    chat("Sami Demo 20 123 456")
    chat("Non, plutôt vendredi")                      # not a name
    assert "vendredi 8 janvier" in chat.last["text"] and chat.last["cards"][0]["type"] == "slots"
    assert chat("détartrage hier")["text"] == say("past", "fr")
