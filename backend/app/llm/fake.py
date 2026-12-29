"""Deterministic offline provider: keyword rules instead of a model.

Used by the tests, when no API key is configured, and as a safety net when Gemini is rate-limited,
so a visitor can still book.
"""
import re

from app.agent.compose import compose
from app.agent.texts import say
from app.agent.tools import clean_name, phones_in
from app.clinic import SERVICES, fold, match_practitioner, match_service
from app.llm.base import Reply, ToolCall, Turn

_INTENTS = {
    "cancel": r"annul\w*|cancel\w*|nalghi|nal8i|الغاء|الغي",
    "move": r"deplac\w*|report\w*|decal\w*|chang\w*|resched\w*|move|nbad+el|baddel|تغيير|تاجيل|نبدل|اغير",
    "human": r"humain|quelqu'un|rappel\w*|conseiller|human|person|call me back|someone|3bed|kalmouni|اتصل|موظف",
    "price": r"tarifs?|prix|combien|coute|prices?|cost|how much|9addech|gaddech|b9addech|سعر|اسعار|الاسعار|كم|بكم|قداش",
    "book": r"rdv|rendez[- ]?vous|reserv\w*|prendre|book\w*|appointment|maw3ed|mawid|موعد\w*|حجز|احجز",
}
_TOPICS = {
    "hours": r"horaires?|ouvert\w*|ferm\w*|hours|open\w*|clos\w*|wa9tech|t7ell\w*|اوقات|تفتح\w*",
    "address": r"adresse|ou (?:etes|se trouve)|address|where|located|win|winkom|عنوان|اين|وين",
    "payment": r"pa(?:yer|iement)|carte|especes|cheque|pay\w*|card|cash|الدفع",
    "parking": r"parking|garer|park",
    "cnam": r"cnam|rembours\w*|insurance",
    "what_to_bring": r"apporter|amener|bring|documents?",
    "contact": r"telephone de la clinique|numero de la clinique|contact\w*",
}


def _has(pattern: str, text: str) -> bool:
    return re.search(rf"(?<!\w)(?:ال)?(?:{pattern})(?!\w)", text) is not None


def asks_for_information(text: str) -> bool:
    """True when a message also asks about prices, hours, parking..., so a list of slots alone would not answer it."""
    folded = fold(text)
    return any(_has(words, folded) for words in (_INTENTS["price"], *_TOPICS.values()))


class FakeLLM:
    name = "fake"

    def generate(self, system: str, turns: list[Turn], tools: list[dict], context: dict) -> Reply:
        state, lang, text = context["state"], context["lang"], fold(context["text"])
        service = match_service(text)
        if turns[-1].role == "tools":
            call, data = turns[-1].results[-1]
            return self._after(call, data, text, lang, state, context, service.id if service else None)
        if "draft" in state and not context["dates"] and not asks_for_information(text) and (name := self._name(context["text"])):
            return self._call("book_appointment", **state["draft"], patient_name=name)
        for intent in ("cancel", "move"):
            if _has(_INTENTS[intent], text):
                return self._call("find_my_appointments")
        if _has(_INTENTS["human"], text):
            return self._call("handoff_to_human", reason="The patient asked to be called back")
        if _has(_INTENTS["price"], text):
            return self._call("list_services")
        if topic := next((t for t, words in _TOPICS.items() if _has(words, text)), None):
            return self._call("get_clinic_info", topic=topic)
        if chosen := self._chosen(state, context):
            if "appointment_id" in chosen:
                return self._call("reschedule_appointment", appointment_id=chosen["appointment_id"], new_slot_id=chosen["id"])
            return self._call("book_appointment", slot_id=chosen["id"], service=chosen["service"])
        wanted = service.id if service else state.get("service")
        if wanted and (service or context["dates"] or context["time"] or context["part"] or _has(_INTENTS["book"], text)):
            return self._call("find_slots", service=wanted, **self._when(context), **self._who(text, wanted))
        if phones_in(context["text"]):  # the number asked for a move or a cancellation
            return self._call("find_my_appointments")
        return Reply(text=say("which_service" if _has(_INTENTS["book"], text) or context["dates"] else "unknown", lang))

    @staticmethod
    def _call(name: str, **args: object) -> Reply:
        return Reply(calls=[ToolCall(name, args)])

    def _after(self, call: ToolCall, data: dict, text: str, lang: str, state: dict, context: dict, service_id: str | None) -> Reply:
        mine = data.get("appointments", [])
        if call.name == "find_my_appointments" and len(mine) == 1:
            if _has(_INTENTS["cancel"], text):
                return self._call("cancel_appointment", appointment_id=mine[0]["id"])
            if state.get("moving"):
                return self._call("find_slots", service=mine[0]["service_id"], appointment_id=mine[0]["id"], **self._when(context))
        return Reply(text=compose(call.name, data, lang, service_id))

    @staticmethod
    def _name(text: str) -> str | None:
        words = re.sub(r"(?i)\+?\d[\d .-]{6,}\d|je m'appelle|mon nom est|my name is|i am|i'm|esmi|اسمي|[,;:]", " ", text)
        name = clean_name(words)
        return name if name and len(name.split()) <= 4 and not match_service(name) else None

    @staticmethod
    def _when(context: dict) -> dict:
        when: dict = {}
        if context["dates"]:
            last = context["dates"][-1]  # "not Monday, rather Wednesday"
            when = {"date_from": last.start.isoformat(), "date_to": last.end.isoformat()}
        return when | ({"part_of_day": context["part"]} if context["part"] else {}) | ({"around_time": context["time"]} if context["time"] else {})

    @staticmethod
    def _who(text: str, service_id: str) -> dict:
        person = match_practitioner(text)
        return {"practitioner": person.id} if person and service_id in person.services and service_id in SERVICES else {}

    @staticmethod
    def _chosen(state: dict, context: dict) -> dict | None:
        """An offered slot named by its time (and day), or 'the first one'."""
        if state.get("offered") and _has(r"premiere?|first|awel|awla|اول|الاولى", fold(context["text"])):
            return state["offered"][0]
        if not context["time"]:
            return None
        stamp = context["time"].replace(":", "")
        days = [f"{d.start:%Y%m%d}" for d in context["dates"]]
        fits = [o for o in state.get("offered", []) if o["id"].endswith(stamp) and (not days or o["id"].split("-")[1] in days)]
        return fits[0] if len(fits) == 1 else None
