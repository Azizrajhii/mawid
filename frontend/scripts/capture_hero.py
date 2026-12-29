"""Write src/data/hero-scene.json from a real local conversation: the landing page never invents a slot or a visit.

Usage, from the repository root: backend/.venv/Scripts/python frontend/scripts/capture_hero.py 2027-01-25
The argument is "today" for the run. It uses a temporary database and the offline rules, so it needs no key and no network.
"""
import json
import os
import sys
import tempfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
MESSAGE = "Hi, I'd like a teeth cleaning next week in the morning"
SESSION = "hero-scene-capture"


def capture(today: str) -> dict:
    from app.agent.core import run_turn
    from app.api import dashboard
    from app.db import Base, SessionLocal, engine
    from app.llm import FakeLLM
    from app.seed import reset_demo

    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        reset_demo(db)
        say = lambda text, action=None: list(run_turn(db, FakeLLM(), SESSION, "web", text, action))[-1]  # noqa: E731
        offer = say(MESSAGE)
        slots = next(c for c in offer["cards"] if c["type"] == "slots")["slots"]
        picked = next(s for s in slots if s["time"] == "09:30")
        say(f"{picked['day']}, {picked['time']}", {"type": "pick", "slot_id": picked["id"]})
        say("Sami Demo, 20 123 456")
        booked = next(c for c in say("Confirm", {"type": "confirm"})["cards"] if c["type"] == "booked")
        day = booked["date"]
        data = dashboard.build(db, SESSION, date.fromisoformat(day))
    return {
        "source": {"now": f"{today}T10:00:00", "model": "offline rules", "script": "frontend/scripts/capture_hero.py"},
        "day": day, "message": MESSAGE, "reply": offer["text"], "service": booked["rows"]["service"],
        "slots": [{"time": s["time"], "picked": s is picked} for s in slots if s["day"] == picked["day"]],
        "practitioners": [{"id": p["id"], "name": p["name"], "role": p["role"], "windows": p["windows"][day]} for p in data["practitioners"]],
        "visits": [{k: a[k] for k in ("practitioner_id", "service", "start", "end", "patient", "channel", "mine")} for a in data["appointments"] if a["date"] == day],
    }


if __name__ == "__main__":
    os.environ |= {"MAWID_NOW": f"{sys.argv[1]}T10:00:00", "LLM_PROVIDER": "fake", "DATABASE_URL": f"sqlite:///{Path(tempfile.mkdtemp()).as_posix()}/hero.sqlite"}
    sys.path.insert(0, str(ROOT / "backend"))
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    scene = capture(sys.argv[1])
    if "--print" in sys.argv:
        print(json.dumps(scene, ensure_ascii=False))
    else:
        (ROOT / "frontend" / "src" / "data" / "hero-scene.json").write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
