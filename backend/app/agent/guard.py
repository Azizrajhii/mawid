"""Checks a model-written reply before the patient sees it: no slot, price or date that did not come from a tool."""
import re
from collections.abc import Iterable
from datetime import date

from app.agent.dates import resolve
from app.agent.language import detect
from app.clinic import fold

_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
_TIME = re.compile(r"(?<![\d/.,])([01]?\d|2[0-3]) ?(?:h|:|heures?) ?([0-5]\d)?(?!\w)")
_TIME_12 = re.compile(r"(?<![\d/.,:])(1[0-2]|[1-9])(?::([0-5]\d))? ?(am|pm|a\.m|p\.m)")
_PRICE = re.compile(r"(\d+(?:[ .,]\d{3})*) ?(?:tnd|dt|dinars?|dinar tounsi|د\.? ?ت|دينار\w*|دنانير)|(?:tnd|dt) ?(\d+)")
_CLAIM = re.compile(
    r"\b(?:est|a ete|sont) (?:bien |maintenant )?(?:confirmee?|reservee?|annulee?|deplacee?)\b|\bj'ai (?:bien )?(?:reserve|annule|deplace|confirme)\b"
    r"|\b(?:is|has been|are) (?:now |successfully )?(?:booked|confirmed|cancell?ed|rescheduled)\b|\bi(?:'ve| have)? (?:booked|cancell?ed|rescheduled)\b|\byou(?:'re| are) (?:all )?(?:booked|set)\b"
    r"|تم (?:ال)?(?:حجز|تاكيد|الغاء|تغيير)|\b(?:tsajjel|t7ajez|tconfirma|talgha)\b"
)


def facts(text: str, today: date) -> set[tuple[str, object]]:
    """Clock times, prices and calendar dates stated in a text."""
    folded = fold(text.translate(_DIGITS))
    found: set[tuple[str, object]] = set()
    for hour, minute in _TIME.findall(folded):
        if int(hour) >= 7:  # below that it is a duration ("1h30"), the clinic opens at 9
            found.add(("time", f"{int(hour):02d}:{minute or '00'}"))
    for hour, minute, half in _TIME_12.findall(folded):
        found.add(("time", f"{int(hour) % 12 + (12 if half.startswith('p') else 0):02d}:{minute or '00'}"))
    for a, b in _PRICE.findall(folded):
        found.add(("price", int(re.sub(r"\D", "", a or b))))
    return found | {("date", hit.start) for hit in resolve(folded, today, explicit_only=True)}


def problems(reply: str, sources: Iterable[str], today: date, lang: str, may_claim_done: bool) -> list[str]:
    """What is wrong with a reply, as instructions the model can act on."""
    known = set().union(*(facts(s, today) for s in sources))
    found = [f"'{value}' ({kind}) does not come from a tool result: call the tool, or remove it" for kind, value in facts(reply, today) - known]
    if not may_claim_done and _CLAIM.search(fold(reply)):
        found.append("nothing has been booked, moved or cancelled: do not say it has")
    spoken = detect(reply, lang)
    if spoken != lang and (lang in ("ar", "en") or spoken in ("ar", "en")):  # French and Derja mix too much to judge
        found.append(f"wrong language: answer in {lang}")
    return sorted(found)
