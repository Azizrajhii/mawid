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
_PRICE = re.compile(r"(\d+(?:[ .,]\d{3})*) ?(?:tunisian )?(?:tnd|dt|dinars?|د\.? ?ت|دينار\w*|دنانير)|(?:tnd|dt) ?(\d+)")
_CLAIM = re.compile(
    r"\b(?:est|a ete|sont) (?:bien |maintenant )?(?:confirmee?|reservee?|annulee?|deplacee?)\b|\bj'ai (?:bien )?(?:reserve|annule|deplace|confirme)\b"
    r"|\b(?:is|has been|are) (?:now |successfully )?(?:booked|confirmed|cancell?ed|rescheduled)\b|\bi(?:'ve| have)? (?:booked|cancell?ed|rescheduled)\b|\byou(?:'re| are) (?:all )?(?:booked|set)\b"
    r"|تم (?:ال)?(?:حجز|تاكيد|الغاء|تغيير)|\b(?:tsajjel|t7ajez|tconfirma|talgha)\b"
)

# Numbers in words would slip past the checks below, so they are sent back to be written in digits.
_NUMBER_EN = r"(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)"
_NUMBER_FR = r"(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)"
_IN_WORDS = re.compile(
    rf"\b(?:{_NUMBER_EN}|{_NUMBER_FR})(?: tunisian)? (?:tnd|dt|dinars?|o'clock|am|pm|in the (?:morning|afternoon)|heures?|minutes?)\b"
    r"|الساعة (?:ال)?(?:واحدة|ثانية|ثالثة|رابعة|خامسة|سادسة|سابعة|ثامنة|تاسعة|عاشرة|حادية|ثانية عشر)|(?:الثامنة|التاسعة|العاشرة) صباحا|(?:الواحدة|الثانية|الثالثة) (?:ظهرا|بعد)|(?:مائة|مئة|خمسون|خمسين|ستون|ثمانون|ثمانين|سبعون|سبعين) (?:دينار|دقيقة)"
)
_CLOSED = re.compile(r"\b(?:fermee?s?|closed|msakk?ra|msaker)\b|مغلق")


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


def problems(reply: str, sources: Iterable[str], today: date, lang: str, may_claim_done: bool, checked_agenda: bool = True) -> list[str]:
    """What is wrong with a reply, as instructions the model can act on."""
    known = set().union(*(facts(s, today) for s in sources))
    found = [f"'{value}' ({kind}) does not come from a tool result: call the tool, or remove it" for kind, value in facts(reply, today) - known]
    if not may_claim_done and _CLAIM.search(fold(reply)):
        found.append("nothing has been booked, moved or cancelled: do not say it has")
    if _IN_WORDS.search(fold(reply)):
        found.append("write every price, time and duration in digits")
    if _CLOSED.search(fold(reply)) and not checked_agenda:
        found.append("you did not look up whether the clinic is or was closed: do not say so")
    spoken = detect(reply, lang)
    if spoken != lang and (lang in ("ar", "en") or spoken in ("ar", "en")):  # French and Derja mix too much to judge
        found.append(f"wrong language: answer in {lang}")
    return sorted(found)
