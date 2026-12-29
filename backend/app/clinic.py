"""The clinic's static data (clinic.json): practitioners, services, hours, holidays, FAQ."""
import json
import re
import unicodedata
from dataclasses import dataclass
from datetime import date, time

from app.config import CLINIC_PATH

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
Window = tuple[time, time]


def fold(text: str) -> str:
    """Lowercase without accents, Arabic vowel marks or typographic apostrophes, for matching."""
    text = unicodedata.normalize("NFKD", text.lower().replace("’", "'").replace("ـ", ""))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", text.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")).strip()


def has_word(text: str, word: str) -> bool:
    """True when `word` appears in `text` as a whole word. Both must be folded. Arabic words may carry a prefix."""
    prefix = r"(?:و|ب|ل|ال|لل|بال|وال)?" if re.search(r"[\u0600-\u06ff]", word) else ""
    return re.search(rf"(?<!\w){prefix}{re.escape(word)}(?!\w)", text) is not None


@dataclass(frozen=True)
class Service:
    id: str
    minutes: int
    price: int
    name: dict[str, str]
    description: dict[str, str]
    aliases: tuple[str, ...]


@dataclass(frozen=True)
class Practitioner:
    id: str
    name: str
    initials: str
    role: dict[str, str]
    hours: dict[str, Window]
    lunch: Window
    services: tuple[str, ...]


def _window(pair: list[str]) -> Window:
    return time.fromisoformat(pair[0]), time.fromisoformat(pair[1])


DATA: dict = json.loads(CLINIC_PATH.read_text(encoding="utf-8"))
SERVICES = {s["id"]: Service(**{**s, "aliases": tuple(fold(a) for a in s["aliases"])}) for s in DATA["services"]}
PRACTITIONERS = {
    p["id"]: Practitioner(**{**p, "hours": {d: _window(w) for d, w in p["hours"].items()}, "lunch": _window(p["lunch"]), "services": tuple(p["services"])})
    for p in DATA["practitioners"]
}
OPENING: dict[str, Window] = {d: _window(w) for d, w in DATA["opening_hours"].items()}
HOLIDAYS: dict[date, dict[str, str]] = {date.fromisoformat(h["date"]): h["name"] for h in DATA["holidays"]}


def match_service(text: str) -> Service | None:
    """A service from its id, its name in any language or an alias inside a sentence.

    The longest match wins, and the generic check-up only when nothing more precise is mentioned."""
    folded = fold(text)
    if folded in SERVICES:
        return SERVICES[folded]
    best: tuple[int, Service] | None = None
    for service in SERVICES.values():
        for word in (*service.aliases, *(fold(n) for n in service.name.values())):
            weight = 0 if service.id == "consultation" else len(word)
            if has_word(folded, word) and (best is None or weight > best[0]):
                best = (weight, service)
    return best[1] if best else None


def match_practitioner(text: str) -> Practitioner | None:
    """A practitioner from an id, first name or last name."""
    words = set(re.findall(r"\w+", fold(text)))
    return next((p for p in PRACTITIONERS.values() if words & set(fold(p.name).split()[1:])), None)
