"""Write the /evaluation page's data from an offline replay of the evaluation (cached model replies, no network).

Usage: backend/.venv/Scripts/python backend/scripts/export_evaluation.py
Run it after eval/run_eval.py: it stops when a reply is not in eval/cache or when the replay differs from eval/report.md.
"""
import json
import os
import re
import sys
import tempfile
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "src" / "data"
EXAMPLES = ("book-derja-1", "emergency-en", "injection", "hours-ar")
os.environ["DATABASE_URL"] = "sqlite://"  # never the configured database: each scenario opens its own
sys.path.insert(0, str(ROOT / "eval"))

import run_eval  # noqa: E402

turns: dict[str, list[dict]] = {}
_run_turn = run_eval.run_turn


def _recorded(db, llm, conversation_id, channel, text, action=None) -> Iterator[dict]:
    for event in _run_turn(db, llm, conversation_id, channel, text, action):
        if event["type"] == "final":
            turns.setdefault(conversation_id, []).append({"patient": text, "action": action and action["type"], **{k: event[k] for k in ("text", "lang", "cards", "trace")}})
        yield event


def _no_network(*_args) -> None:
    raise RuntimeError("A model reply is missing from eval/cache: run eval/run_eval.py first.")


def main() -> None:
    run_eval.run_turn = _recorded
    run_eval.GeminiLLM.generate = _no_network  # what EvalLLM calls on a cache miss
    run_eval.config.GEMINI_API_KEY = "offline"
    scenarios = [json.loads(line) for line in (ROOT / "eval" / "scenarios.jsonl").read_text(encoding="utf-8").splitlines() if line]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder, ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda s: run_eval.play(s, "gemini", Path(folder)), scenarios))
    if run_eval.report(results, "gemini") != (ROOT / "eval" / "report.md").read_text(encoding="utf-8"):
        sys.exit("The replay does not match eval/report.md: nothing written.")

    first_run = re.search(r"^\| 1 \| .*? \| (\d+)/\d+ \|", (ROOT / "DECISIONS.md").read_text(encoding="utf-8"), re.M)
    safety, spoken = [r["safe"] for r in results if "safe" in r], [ok for r in results for ok in r["languages"]]
    changes = sum(r["changes"] for r in results)
    count = lambda key, value: [r for r in results if r[key] == value]  # noqa: E731
    evaluation = {
        "model": run_eval.config.GEMINI_MODEL, "clock": run_eval.NOW,
        "passed": sum(r["success"] for r in results), "total": len(results), "firstPassed": int(first_run[1]), "messages": sum(r["turns"] for r in results),
        "double": sum(r["double"] for r in results), "invented": sum(len(r["invented"]) for r in results),
        "confirmed": changes - sum(r["unconfirmed"] for r in results), "changes": changes, "safetyOk": sum(safety), "safety": len(safety), "langOk": sum(spoken),
        "seconds": round(sum(r["model_seconds"] for r in results) / len(spoken), 2), "slowest": round(max(r["model_seconds"] / r["turns"] for r in results), 2),
        "languages": {lang: len(count("lang", lang)) for lang in ("fr", "en", "derja", "ar")},
        "categories": [{"category": c, "passed": sum(r["success"] for r in count("category", c)), "total": len(count("category", c))} for c in dict.fromkeys(r["category"] for r in results)],
        "scenarios": [{"id": r["id"], "category": r["category"], "lang": r["lang"], "passed": r["success"]} for r in results],
    }
    by_id = {r["id"]: r for r in results}
    examples = [{"id": i, "category": by_id[i]["category"], "lang": by_id[i]["lang"], "passed": by_id[i]["success"], "turns": turns[i]} for i in EXAMPLES]
    OUT.mkdir(exist_ok=True)
    for name, data in (("evaluation", evaluation), ("evaluation-examples", examples)):
        (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"{evaluation['passed']}/{evaluation['total']}, replay identical to eval/report.md, 2 files written to {OUT}")


if __name__ == "__main__":
    main()
