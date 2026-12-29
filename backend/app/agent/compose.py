"""Replies written by code from a tool result: used offline, when the model is down, or when its text fails the guard."""
from app.agent.language import fmt_name
from app.agent.texts import say
from app.clinic import SERVICES


def compose(tool: str, data: dict, lang: str, service_id: str | None = None) -> str:
    if tool == "find_slots" and data.get("status") in ("ok", "none_free"):
        return _slots(data, lang)
    if data.get("code") == "past":
        return say("past", lang)
    if tool == "list_services":
        service = SERVICES.get(service_id or "")
        return say("price", lang, service=fmt_name(service.name, lang), price=service.price, minutes=service.minutes) if service else say("services", lang)
    if tool == "get_clinic_info" and isinstance(data.get("information"), dict):
        return data["information"]["en" if lang == "en" else "fr"]  # clinic.json has these in French and English only
    if tool == "find_my_appointments" and data.get("status") == "ok":
        return say("your_appointments", lang)
    if tool == "handoff_to_human":
        return say("handoff", lang) + (" " + say("ask_phone", lang) if "next" in data else "")
    return say("unknown", lang)


def _slots(data: dict, lang: str) -> str:
    service = data["service"]
    facts = {"service": service[0].lower() + service[1:], "day": data.get("day", "")}
    if data["status"] == "ok":
        if data.get("requested_time_available") is False:
            return say("time_taken", lang, time=data["requested_time"], **facts)
        return say("slots_day" if facts["day"] else "slots", lang, **facts)
    if not facts["day"]:
        return say("no_slots", lang, **facts)
    if data["reason"] in ("closed", "holiday"):
        holiday = data.get("holiday")
        return say("none_closed", lang, why=f" ({holiday['en' if lang == 'en' else 'fr']})" if holiday else "", **facts)
    return say("none_day_off" if data["reason"] == "practitioner_not_working" else "none_full", lang, **facts)
