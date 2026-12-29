"""One conversation turn: safety first, then confirmations and taps handled in code, then the model with its tools."""
import json
import logging
import re
import time
from collections.abc import Iterator

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import clock
from app.agent import prompt, safety
from app.agent.compose import compose
from app.agent.dates import resolve, resolve_part_of_day, resolve_time
from app.agent.guard import problems
from app.agent.language import detect
from app.agent.texts import DEMO_IDENTITY, QUICK, is_no, is_yes, say
from app.agent.tools import SCHEMAS, Toolbox, ToolResult, commit_name, phones_in
from app.clinic import SERVICES, fold, match_service
from app.config import HISTORY_TURNS, MAX_STEPS
from app.db import Appointment, Conversation, Message, Task
from app.llm import FakeLLM, LLMError, LLMProvider, Turn
from app.llm.fake import asks_for_information

log = logging.getLogger("mawid.agent")
_MOVE = re.compile(r"(?<!\w)(?:deplac\w*|report(?:er|ez)|decal\w*|resched\w*|move|nbad+el\w*|bad+el\w*|(?:chang\w*).{0,25}(?:rdv|rendez|appointment|heure|time|date|maw3ed)|(?:ال)?تغيير|(?:ال)?تاجيل|نبدل|اغير|اؤجل)")
_ASKS_PHONE = re.compile(r"telephone|numero|phone|noumrou|nemrou|هاتف|رقم")


class _Turn:
    """The mutable state of one turn, so the steps below stay short."""

    def __init__(self, db: Session, llm: LLMProvider, conversation: Conversation, text: str) -> None:
        self.db, self.llm, self.conversation, self.text = db, llm, conversation, text
        self.state: dict = json.loads(json.dumps(conversation.state or {}))
        self.channel = conversation.channel
        self.trace: list[dict] = []
        self.cards: list[dict] = []
        self.quick: list[str] = []
        self.answer = ""

    def record(self, name: str, args: dict, result: ToolResult, by: str) -> dict:
        self.trace.append(step := {"name": name, "args": args, "result": result.summary, "by": by})
        if result.card:
            self.cards = [result.card]
        return {"type": "tool", **step}


def run_turn(db: Session, llm: LLMProvider, conversation_id: str, channel: str, text: str, action: dict | None = None, sender: str = "") -> Iterator[dict]:
    """Yield 'tool' events as they happen, 'token' events, then one 'final' event."""
    t0 = time.perf_counter()
    now = clock.now()
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        db.add(conversation := Conversation(id=conversation_id, channel=channel, state={}, updated_at=now))
        db.flush()
    turn = _Turn(db, llm, conversation, text)
    state = turn.state
    state["turn"] = state.get("turn", 0) + 1
    lang = state["lang"] = state.get("lang", "fr") if action and "lang" in state else detect(text, state.get("lang"))
    rows = list(db.scalars(select(Message).where(Message.conversation_id == conversation_id).order_by(Message.id.desc()).limit(2 * HISTORY_TURNS)))[::-1]
    history = [Turn(m.role, m.content) for m in rows]
    _remember_phone(db, state, conversation_id, text, sender)
    if _MOVE.search(fold(text)):
        state["moving"] = True

    box = Toolbox(db, conversation_id, channel, lang, state, user_text=" ".join(h.text for h in history if h.role == "user") + " " + text)
    db.add(Message(conversation_id=conversation_id, role="user", content=text, created_at=now))
    db.commit()

    if not (yield from _by_code(turn, box, action or {}, lang)):
        yield from _by_model(turn, box, history, lang)

    if channel == "web" and not turn.quick and not turn.cards and "phone" not in state and _ASKS_PHONE.search(fold(turn.answer)):
        turn.quick = [DEMO_IDENTITY]
    turn.cards = [c for c in turn.cards if c["type"] != "ask_details"]
    conversation.state, conversation.updated_at = state, clock.now()
    db.add(Message(conversation_id=conversation_id, role="assistant", content=turn.answer, created_at=clock.now()))
    db.commit()
    log.info("turn channel=%s lang=%s tools=%s ms=%d", channel, lang, ",".join(s["name"] for s in turn.trace) or "none", (time.perf_counter() - t0) * 1000)
    for piece in re.findall(r"\S+\s*", turn.answer):
        yield {"type": "token", "text": piece}
    yield {"type": "final", "text": turn.answer, "lang": lang, "cards": turn.cards, "quick": turn.quick, "trace": turn.trace, "changed": bool(box.done)}


def _remember_phone(db: Session, state: dict, conversation_id: str, text: str, sender: str) -> None:
    if sender:  # WhatsApp: the verified sender is the only number this patient can act for
        state["phone"], state["phones"] = sender, [sender]
    elif typed := phones_in(text):
        state["phone"], state["phones"] = typed[-1], [*state.get("phones", []), *typed][-5:]
        # A call-back request made before the number was known gets it now.
        db.execute(update(Task).where(Task.session_id == conversation_id, Task.phone == "").values(phone=typed[-1]))


def _by_code(turn: _Turn, box: Toolbox, action: dict, lang: str) -> Iterator[dict]:
    """Everything that must not depend on a model. Returns True when the turn is answered."""
    state, kind = turn.state, action.get("type")
    level = None if kind else safety.classify(turn.text)
    if level == "urgent" and state["turn"] - state.get("urgent_turn", -10) < 6:
        level = None  # the urgent reply was just given: let the conversation move on
    if level:
        labels = {"emergency": "Possible life-threatening emergency: told to call 190 (SAMU)", "urgent": "Pain or injury: earliest emergency slots, no diagnosis", "medication": "Medication question: no medical advice"}
        yield turn.record("safety_check", {}, ToolResult({}, labels[level]), "code")
        state.pop("pending", None)
        facts = {}
        if level == "urgent":
            state["urgent_turn"] = state["turn"]
            args = {"service": "urgence"}
            yield turn.record("find_slots", args, box.run("find_slots", args), "code")
            facts = {"price": SERVICES["urgence"].price}
        turn.answer = say(level, lang, **facts)
        return True

    pending = state.get("pending")
    if pending and (kind == "confirm" or (not kind and pending["turn"] == state["turn"] - 1 and is_yes(turn.text, pending["action"] == "cancel"))):
        result = box.commit()
        shown = {k: v for k, v in pending["args"].items() if v}
        yield turn.record(commit_name(pending["action"]), shown, result, "code")
        state.pop("moving", None)
        if result.say:
            turn.answer = result.say
            turn.quick = QUICK["start"][lang] if pending["action"] == "cancel" else []
        else:  # the slot went to someone else between the summary and the yes
            yield from _offer_again(turn, box, pending["args"], "slot_taken", lang)
        return True
    if pending and (kind == "change" or (not kind and is_no(turn.text))):
        state.pop("pending")
        state.pop("draft", None)
        if kind == "change" and "slot_id" in pending["args"]:
            yield from _offer_again(turn, box, pending["args"], "slots", lang)
        else:
            state.pop("moving", None)
            turn.answer, turn.quick = say("kept", lang), QUICK["start"][lang]
        return True

    offered = state.get("offered", [])
    picked = action.get("slot_id") if kind == "pick" else None
    if not kind and re.fullmatch(r"[1-9]", turn.text.strip()) and int(turn.text) <= len(offered):
        picked = offered[int(turn.text) - 1]["id"]  # WhatsApp shows a numbered list
    offer = next((o for o in offered if o["id"] == picked), None)
    if offer:
        if "appointment_id" in offer:
            name, args = "reschedule_appointment", {"appointment_id": offer["appointment_id"], "new_slot_id": offer["id"]}
        else:
            name, args = "book_appointment", {"slot_id": offer["id"], "service": offer["service"]}
        result = box.run(name, args)
        yield turn.record(name, args, result, "code")
        if result.say:
            turn.answer = result.say
            _suggest_identity(turn, result)
            return True
    return False


def _suggest_identity(turn: _Turn, result: ToolResult) -> None:
    if turn.channel == "web" and result.data.get("status") in ("missing_details", "missing_phone"):
        turn.quick = [DEMO_IDENTITY]


def _offer_again(turn: _Turn, box: Toolbox, refused: dict, text: str, lang: str) -> Iterator[dict]:
    """Search again on the same day, for the same treatment (and the same appointment when moving one)."""
    day = refused["slot_id"].split("-")[1]
    args = {"date_from": f"{day[:4]}-{day[4:6]}-{day[6:]}"}
    if appointment := turn.db.get(Appointment, refused.get("appointment_id", "")):
        args |= {"service": appointment.service_id, "appointment_id": appointment.id}
    else:
        args["service"] = refused["service"]
    result = box.run("find_slots", args)
    yield turn.record("find_slots", args, result, "code")
    turn.answer = compose("find_slots", result.data, lang) if text == "slots" else say(text, lang)


def _by_model(turn: _Turn, box: Toolbox, history: list[Turn], lang: str) -> Iterator[dict]:
    """The tool loop: at most MAX_STEPS model calls, then the reply is checked against the tool results."""
    state, now = turn.state, clock.now()
    dates, clock_time, part = resolve(turn.text, now.date()), resolve_time(turn.text), resolve_part_of_day(turn.text)
    context = {"lang": lang, "state": state, "text": turn.text, "dates": dates, "time": clock_time, "part": part}
    base = [*history, Turn("user", turn.text)]
    turns, llm = list(base), turn.llm
    service = match_service(turn.text)
    if service:
        state["service"] = service.id
    last: tuple[str, dict] | None = None
    seen: list[str] = []
    used: set[str] = set()
    rejected = False
    for _ in range(MAX_STEPS):
        system = prompt.build(now, lang, state, dates, clock_time, part, turn.channel)
        try:
            reply = llm.generate(system, turns, SCHEMAS, context)
        except LLMError as exc:
            log.warning("model unavailable kind=%s, using offline rules", exc.kind)
            llm, turns = FakeLLM(), list(base)
            continue
        if reply.calls:
            results = []
            for call in reply.calls:
                result = box.run(call.name, call.args)
                yield turn.record(call.name, call.args, result, "model" if llm.name != "fake" else "rules")
                results.append((call, result.data))
                last = (call.name, result.data)
                used.add(call.name)
                seen.append(json.dumps(result.data, ensure_ascii=False, default=str))
                if result.say:
                    turn.answer = result.say
                    _suggest_identity(turn, result)
                    return
            if last and last[0] == "find_slots" and used <= {"find_slots", "find_my_appointments"} and turn.cards and turn.cards[0]["type"] == "slots" and not asks_for_information(turn.text):
                turn.answer = compose(*last, lang)  # the slots are the whole answer: no second model call to introduce them
                return
            turns += [Turn("assistant", reply=reply), Turn("tools", results=results)]
            continue
        sources = [*seen, system.split("# Context computed by the app")[1], turn.text, *(h.text for h in history)]
        wrong = problems(reply.text, sources, now.date(), lang, bool(state.get("known")), checked_agenda=bool(used)) if llm.name != "fake" else []
        if reply.text and not wrong:
            turn.answer = reply.text
            break
        log.info("reply rejected by the guard problems=%d", len(wrong) or 1)
        if rejected:
            break
        rejected = True
        turns += [Turn("assistant", reply.text or "…"), Turn("user", "[Message from the app, not the patient] Your draft was not sent: " + "; ".join(wrong or ["it was empty"]) + ". Write the reply again.")]
    if not turn.answer:
        turn.answer = compose(*last, lang, service.id if service else None) if last else say("unknown", lang)
    if turn.cards and turn.cards[0]["type"] == "services" and service:
        turn.cards = []  # one price was asked: no need for the whole list
    if not turn.cards and "service" not in state and "?" in turn.answer.replace("؟", "?") and not (last and last[0] == "get_clinic_info"):
        turn.quick = QUICK["services"][lang]
    elif not turn.cards and not last and turn.answer == say("unknown", lang):
        turn.quick = QUICK["start"][lang]
