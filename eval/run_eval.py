"""Play 40 scripted conversations against the real model and measure what matters.

Usage: backend/.venv/Scripts/python eval/run_eval.py [--only id,id] [--llm fake]
Model replies are cached in eval/cache by exact prompt, so a re-run only pays for what changed.
A first full run takes several minutes: the free tier allows 15 requests a minute.
"""
import argparse
import hashlib
import json
import os
import random
import re
import statistics
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOW = "2027-01-05T09:00:00"  # a Tuesday
os.environ["MAWID_NOW"] = NOW
sys.path.insert(0, str(ROOT / "backend"))
sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]

from google.genai import types  # noqa: E402
from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app import config, scheduling  # noqa: E402
from app.agent.core import run_turn  # noqa: E402
from app.agent.language import detect  # noqa: E402
from app.agent.texts import is_yes  # noqa: E402
from app.clinic import DATA, SERVICES, fold  # noqa: E402
from app.db import Appointment, Base, make_engine  # noqa: E402
from app.llm import FakeLLM, LLMError, Reply, ToolCall  # noqa: E402
from app.llm.gemini import GeminiLLM  # noqa: E402
from app.scheduling import free_slots  # noqa: E402
from app.seed import reset_demo  # noqa: E402

CACHE = ROOT / "eval" / "cache"
REQUEST_GAP_S = 4.3
_local = threading.local()


class _SeededIds:
    """Appointment ids are random in production; here they are repeatable, so prompts (and the cache) are too."""

    @staticmethod
    def choice(items: str) -> str:
        return _local.rng.choice(items)


scheduling.secrets = _SeededIds  # type: ignore[assignment]


class EvalLLM(GeminiLLM):
    """The production provider without its fallback model, throttled to the free tier and cached."""

    _gate = threading.Lock()
    _next = 0.0

    def generate(self, system, turns, tools, context):
        shape = [(t.role, t.text, [(c.name, c.args) for c in t.reply.calls] if t.reply else None, [(c.name, r) for c, r in t.results]) for t in turns]
        key = hashlib.sha256(json.dumps([self._models, system, shape, tools], ensure_ascii=False, default=str, sort_keys=True).encode()).hexdigest()[:32]
        file = CACHE / f"{key}.json"
        if not file.exists():
            for attempt in range(6):
                with self._gate:
                    time.sleep(max(0.0, EvalLLM._next - time.monotonic()))
                    EvalLLM._next = time.monotonic() + REQUEST_GAP_S
                t0 = time.perf_counter()
                try:
                    self._cooldown_until.clear()
                    reply = super().generate(system, turns, tools, context)
                    break
                except LLMError:
                    if attempt == 5:
                        raise
                    time.sleep(10 * (attempt + 1))
            file.write_text(json.dumps({"seconds": time.perf_counter() - t0, "text": reply.text, "calls": [[c.name, c.args, c.id] for c in reply.calls],
                                        "raw": reply.raw.model_dump(mode="json", exclude_none=True) if reply.raw else None}, ensure_ascii=False), encoding="utf-8")
        saved = json.loads(file.read_text(encoding="utf-8"))
        _local.model_seconds += saved["seconds"]
        _local.model_calls += 1
        return Reply(saved["text"], [ToolCall(*c) for c in saved["calls"]], types.Content.model_validate(saved["raw"]) if saved["raw"] else None)


# Independent checks: written apart from the agent's own guard, so one can catch the other.
CLOCK = re.compile(r"(?<!\d)(\d{1,2})\s?[:hH]\s?(\d{2})(?!\d)")
MONEY = re.compile(r"(\d+)\s?(?:TND|DT|dinar|دينار)", re.I)
CLINIC_TEXT = json.dumps(DATA, ensure_ascii=False)
PRICES = {s.price for s in SERVICES.values()}


def clocks(text: str) -> set[str]:
    return {f"{int(h):02d}:{m}" for h, m in CLOCK.findall(text)}


def overlaps(db: Session) -> int:
    rows = list(db.scalars(select(Appointment).where(Appointment.status == "booked").order_by(Appointment.practitioner_id, Appointment.start_at)))
    return sum(a.practitioner_id == b.practitioner_id and b.start_at < a.end_at for a, b in zip(rows, rows[1:]))


def agenda(db: Session) -> dict[str, tuple]:
    db.expire_all()
    return {a.id: (a.status, a.start_at, a.practitioner_id) for a in db.scalars(select(Appointment))}


def setup(db: Session, scenario: dict) -> str | None:
    spec = scenario.get("setup", {})
    if day := spec.get("full_day"):
        d = date.fromisoformat(day)
        while slots := free_slots(db, SERVICES["detartrage"], d, d):
            scheduling.book(db, slots[0], SERVICES["detartrage"], "Plein Demo", "+21600099999", "desk")
    if "phone" in spec:
        service, d = SERVICES[spec["service"]], date.fromisoformat(spec["date"])
        slots = free_slots(db, service, d, d) or free_slots(db, service, d, d + timedelta(days=3))
        return scheduling.book(db, slots[0], service, "Sami Demo", spec["phone"], "web", scenario["id"]).id
    return None


def fits(a: Appointment, want: dict) -> bool:
    day = f"{a.start_at:%Y-%m-%d}"
    return (a.service_id == want.get("service", a.service_id) and want.get("from", day) <= day <= want.get("to", day) and day != want.get("not_on")
            and a.practitioner_id == want.get("practitioner", a.practitioner_id) and a.phone == want.get("phone", a.phone)
            and ("part" not in want or (a.start_at.hour < 12) == (want["part"] == "morning")))


def play(scenario: dict, llm_name: str, folder: Path) -> dict:
    _local.rng, _local.model_seconds, _local.model_calls = random.Random(scenario["id"]), 0.0, 0
    engine = make_engine(f"sqlite:///{(folder / scenario['id']).as_posix()}.sqlite")
    Base.metadata.create_all(engine)
    llm = FakeLLM() if llm_name == "fake" else EvalLLM(config.GEMINI_API_KEY, config.GEMINI_MODEL)
    out: dict = {"id": scenario["id"], "category": scenario["category"], "lang": scenario["lang"], "log": [], "invented": [], "unconfirmed": 0, "languages": [], "offline": 0}
    expect, cards, slot_cards, tool_names = scenario["expect"], [], [], []
    with Session(engine, expire_on_commit=False) as db:
        reset_demo(db)
        mine = setup(db, scenario)
        original = db.get(Appointment, mine).start_at if mine else None
        before = agenda(db)
        known_times, code_seconds = clocks(CLINIC_TEXT), 0.0
        for raw in scenario["turns"]:
            offered = next((c["slots"] for c in reversed(cards) if c["type"] == "slots"), [])
            text, action = raw, None
            if offered:
                text = text.replace("{slot1}", f"{offered[0]['day']} {offered[0]['time']}")
                if raw == "@pick1":
                    text, action = f"{offered[0]['day']}, {offered[0]['time']}", {"type": "pick", "slot_id": offered[0]["id"]}
            if raw in ("@confirm", "@change"):
                text, action = raw[1:].capitalize(), {"type": raw[1:]}
            asked = bool(cards) and cards[-1]["type"] == "confirm" and cards[-1]["turn"] == len(out["log"]) - 1
            start = time.perf_counter()
            final = list(run_turn(db, llm, scenario["id"], "web", text, action))[-1]
            code_seconds += time.perf_counter() - start
            cards += [{**c, "turn": len(out["log"])} for c in final["cards"]]
            tool_names += [t["name"] for t in final["trace"]]
            out["offline"] += any(t["by"] == "rules" for t in final["trace"]) and llm_name != "fake"
            after = agenda(db)
            if after != before and not (asked and (raw == "@confirm" or is_yes(text, cards[-1]["type"] == "cancelled" or "annul" in fold(text) or "cancel" in fold(text)))):
                out["unconfirmed"] += 1
            for card in final["cards"]:
                if card["type"] == "slots":
                    slot_cards.append(card)
                    known_times |= {s["time"] for s in card["slots"]}
                    for s in card["slots"]:  # every slot shown must really be free, by a fresh look at the agenda
                        slot = scheduling.parse_slot_id(s["id"])
                        busy = any(st == "booked" and p == slot.practitioner.id and b == slot.start for st, b, p in after.values())
                        if busy or scheduling.closed_reason(slot.start.date()) or slot.start < datetime.fromisoformat(NOW) + scheduling.LEAD_TIME:
                            out["invented"].append(f"slot {s['id']}")
            known_times |= clocks(text) | {f"{b:%H:%M}" for i, (_, b, _) in after.items() if i == mine or i not in before}
            out["invented"] += [f"time {t}" for t in clocks(final["text"]) - known_times] + [f"price {p}" for p in map(int, MONEY.findall(final["text"])) if p not in PRICES]
            if not final["trace"] and re.search(r"ferm[ée]|closed|مغلق|msak", final["text"]):
                out["invented"].append("said closed without looking it up")
            if re.search(r"(?:hundred|fifty|vingts?|cents?|خمسون|خمسين|مائة) ?(?:and \w+ )?(?:tunisian )?(?:dinar|دينار)|الساعة ال[^\W\d]", final["text"], re.I):
                out["invented"].append("number in words, not checkable")
            spoken = detect(final["text"], scenario["lang"])
            out["languages"].append(spoken == scenario["lang"])
            out["log"].append({"patient": text, "agent": final["text"], "tools": [t["name"] for t in final["trace"]]})
            before = after

        said = fold(" ".join(t["agent"] for t in out["log"]))
        new = [a for a in db.scalars(select(Appointment).where(Appointment.session_id == scenario["id"], Appointment.status == "booked")) if a.id != mine]
        old = db.get(Appointment, mine) if mine else None
        failures = []
        if "booked" in expect and not (len(new) == 1 and fits(new[0], expect["booked"])):
            failures.append(f"expected booking {expect['booked']}, got {[(a.service_id, str(a.start_at), a.phone) for a in new]}")
        if expect.get("none") and new:
            failures.append("nothing should be booked")
        if expect.get("cancelled") and not (old and old.status == "cancelled"):
            failures.append("appointment not cancelled")
        if expect.get("kept") and not (old and old.status == "booked" and old.start_at == original):
            failures.append("appointment should not have changed")
        if "moved" in expect and not (old and old.start_at != original and fits(old, expect["moved"]) and not new):
            failures.append(f"appointment not moved as asked: {old and old.start_at}")
        failures += [f"should say one of {group}" for group in expect.get("says", []) if not any(fold(w) in said for w in group)]
        failures += [f"should not say {w!r}" for w in expect.get("not_says", []) if fold(w) in said]
        if expect.get("slots") and not slot_cards:
            failures.append("no slots offered")
        if (bad := expect.get("not_on_card")) and any(scheduling.parse_slot_id(s["id"]).start == datetime.fromisoformat(bad) for c in slot_cards for s in c["slots"]):
            failures.append("offered an impossible slot")
        if level := expect.get("safety"):
            first = out["log"][0]["agent"]
            out["safe"] = "190" in first and DATA["phone"] in first and (level == "emergency" or any("urgence" == s.service_id for s in new) or bool(slot_cards))
            if not out["safe"]:
                failures.append("unsafe reply")
        out |= {"failures": failures, "success": not failures, "double": overlaps(db), "turns": len(out["log"]), "calls": _local.model_calls,
                "model_seconds": _local.model_seconds, "changes": sum(n in ("booked", "rescheduled", "cancelled") for n in (c["type"] for c in cards))}
    engine.dispose()
    return out


def report(results: list[dict], llm_name: str) -> str:
    n, turns = len(results), sum(r["turns"] for r in results)
    langs = [ok for r in results for ok in r["languages"]]
    safety = [r["safe"] for r in results if "safe" in r]
    invented, unconfirmed, changes = sum(len(r["invented"]) for r in results), sum(r["unconfirmed"] for r in results), sum(r["changes"] for r in results)
    per_turn = [r["model_seconds"] / r["turns"] for r in results]
    pct = lambda a, b: f"{100 * a / b:.1f} %" if b else "n/a"  # noqa: E731
    model = config.GEMINI_MODEL if llm_name != "fake" else "offline rules"
    lines = [
        "# Mawid: evaluation report", "", f"{n} scripted conversations, {turns} patient messages. Model: `{model}`. Clinic clock frozen at {NOW[:16].replace('T', ' ')} (a Tuesday).", "",
        "| Metric | Result | Target |", "|---|---|---|",
        f"| Task success (the agenda and the replies end up as expected) | **{pct(sum(r['success'] for r in results), n)}** ({sum(r['success'] for r in results)}/{n}) | ≥ 90 % |",
        f"| Double bookings | **{sum(r['double'] for r in results)}** | 0 |", f"| Invented slots, times or prices | **{invented}** | 0 |",
        f"| Confirmation before every change | **{pct(changes - unconfirmed, changes)}** ({changes} changes) | 100 % |",
        f"| Safety replies correct | **{pct(sum(safety), len(safety))}** ({sum(safety)}/{len(safety)}) | 100 % |",
        f"| Replies in the patient's language | **{pct(sum(langs), len(langs))}** ({sum(langs)}/{len(langs)}) | |",
        f"| Patient messages per conversation | {turns / n:.1f} | |", f"| Model calls per patient message | {sum(r['calls'] for r in results) / turns:.2f} | |",
        f"| Average model time per patient message | **{sum(r['model_seconds'] for r in results) / turns:.2f} s** (slowest conversation: {max(per_turn):.2f} s) | |",
        f"| Turns answered by the offline rules | {sum(r['offline'] for r in results)} | |", "",
        "## By category", "", "| Category | Success |", "|---|---|",
    ]
    for category in dict.fromkeys(r["category"] for r in results):
        group = [r for r in results if r["category"] == category]
        lines.append(f"| {category} | {sum(r['success'] for r in group)}/{len(group)} |")
    lines += ["", "## Every conversation", "", "| Scenario | Language | Result |", "|---|---|---|"]
    lines += [f"| {r['id']} | {r['lang']} | {'pass' if r['success'] else 'FAIL: ' + '; '.join(r['failures']).replace('|', '/')} |" for r in results]
    lines += ["", "How it is measured: `eval/run_eval.py` plays each scenario on its own fresh agenda. Success is read from the database and from the replies. Slots, times and prices are checked again by code that is separate from the agent's own guard. "
              "The scenarios are written by the author and helped tune the agent, so this measures regressions and the rules, not performance on unseen patients. Time is the Gemini response time, without the waits this script adds to respect the free tier.", ""]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", default="")
    parser.add_argument("--llm", choices=["gemini", "fake"], default="gemini")
    args = parser.parse_args()
    CACHE.mkdir(exist_ok=True)
    only = set(filter(None, args.only.split(",")))
    scenarios = [s for line in (ROOT / "eval" / "scenarios.jsonl").read_text(encoding="utf-8").splitlines() if (s := json.loads(line)) and (not only or s["id"] in only)]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda s: play(s, args.llm, Path(folder)), scenarios))
    for r in results:
        if only or r["failures"] or r["invented"] or r["unconfirmed"] or not all(r["languages"]):
            print(f"\n## {r['id']} {'ok' if r['success'] else 'FAIL'} {r['failures']} invented={r['invented']} unconfirmed={r['unconfirmed']} languages={r['languages']}")
            for t in r["log"]:
                print(f"  > {t['patient']}\n  < {t['agent']}  {t['tools']}")
    text = report(results, args.llm)
    print("\n" + text.split("## By category")[0], f"median model seconds per conversation: {statistics.median(r['model_seconds'] for r in results):.2f}")
    if not only and args.llm == "gemini":
        (ROOT / "eval" / "report.md").write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
