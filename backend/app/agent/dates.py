"""Natural dates in French, English, Arabic and Derja, resolved in code against the clinic's clock."""
import re
from dataclasses import dataclass
from datetime import date, timedelta

from app.agent.language import MONTHS
from app.clinic import fold

_DAY_WORDS = (
    "lundi monday ethnin lethnin letnin thnin tnin الاثنين اثنين",
    "mardi tuesday ethleth thleth tleta thletha الثلاثاء الثلاثا ثلاثاء",
    "mercredi wednesday lerb3a erb3a larb3a الاربعاء اربعاء الاربعا",
    "jeudi thursday khmis lkhmis 5mis الخميس خميس",
    "vendredi friday jom3a jomaa ejjom3a الجمعة جمعة",
    "samedi saturday sebt essebt السبت سبت",
    "dimanche sunday a7ad l7ad ahad el7ad الاحد",
)
_WEEKDAY = {fold(w): i for i, words in enumerate(_DAY_WORDS) for w in words.split()}
_MONTH = {fold(name): i + 1 for names in MONTHS.values() for i, name in enumerate(names)}
_MONTH |= {fold(w): i + 1 for i, words in enumerate((
    "janv jan janfi يناير", "fev fevr feb fivri فبراير", "mar", "avr apr afril ابريل", "مايو", "jun يونيو", "juil jul jwilya يوليو",
    "aug out اغسطس", "sept sep septembre", "oct", "nov", "dec")) for w in words.split()}
_NEXT = r"(?:prochaine?|next|coming|jey|jeya|ejjey|ejjeya|ejjeyya|elli jey|elli jeya|القادم|القادمة|المقبل|المقبلة|الجاي|الجاية)"
_WD = "|".join(sorted(map(re.escape, _WEEKDAY), key=len, reverse=True))
_MN = "|".join(sorted(map(re.escape, _MONTH), key=len, reverse=True))
_NUM = {"un": 1, "une": 1, "one": 1, "a": 1, "deux": 2, "two": 2, "trois": 3, "three": 3, "quatre": 4, "four": 4, "cinq": 5, "five": 5}
_N = r"(\d{1,2}|" + "|".join(_NUM) + ")"


@dataclass(frozen=True)
class DateHit:
    text: str
    start: date
    end: date
    alternative: date | None = None  # "next Thursday" said on a Tuesday can mean this week or the week after
    weekday_mismatch: bool = False   # "lundi 5 janvier" when the 5th is a Tuesday


def _year_for(day: int, month: int, today: date, year: str | None) -> date | None:
    try:
        if year:
            return date(int(year) + (2000 if len(year) == 2 else 0), month, day)
        found = date(today.year, month, day)
        # A date that just passed is a mistake to point out; one from long ago means next year.
        return found if (today - found).days <= 60 else date(today.year + 1, month, day)
    except ValueError:
        return None


def _month_day(day: int, today: date) -> date | None:
    """'le 12': the next 12th of a month."""
    for offset in range(3):
        month = today.month + offset
        try:
            found = date(today.year + (month - 1) // 12, (month - 1) % 12 + 1, day)
        except ValueError:
            continue
        if found >= today:
            return found
    return None


def resolve(text: str, today: date, explicit_only: bool = False) -> list[DateHit]:
    """Every date expression of the text, in reading order. `explicit_only` keeps day-and-month dates."""
    rest = fold(text)
    hits: list[tuple[int, DateHit]] = []

    def take(pattern: str, build) -> None:
        nonlocal rest
        for m in list(re.finditer(rf"(?<!\w)(?:{pattern})(?!\w)", rest)):
            hit = build(m)
            if hit:
                hits.append((m.start(), hit if isinstance(hit, DateHit) else DateHit(m[0].strip(), hit, hit)))
                rest = rest[:m.start()] + "·" * (m.end() - m.start()) + rest[m.end():]

    def explicit(day: int, month: int, year: str | None, weekday: str | None, raw: str) -> DateHit | None:
        found = _year_for(day, month, today, year)
        return found and DateHit(raw, found, found, weekday_mismatch=bool(weekday) and _WEEKDAY[weekday] != found.weekday())  # type: ignore[return-value]

    def span(first: date, last: date):
        return lambda m: DateHit(m[0], first, last)

    monday = today - timedelta(days=today.weekday())
    wd = rf"(?:({_WD}),?\s+(?:le |the |el )?)?"
    take(r"(\d{4})-(\d{2})-(\d{2})", lambda m: explicit(int(m[3]), int(m[2]), m[1], None, m[0]))
    take(wd + r"(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?", lambda m: explicit(int(m[2]), int(m[3]), m[4], m[1], m[0]))
    take(wd + rf"(\d{{1,2}})(?:er|st|nd|rd|th)?\s+(?:of |de )?({_MN})\.?(?:,?\s+(\d{{4}}))?", lambda m: explicit(int(m[2]), _MONTH[m[3]], m[4], m[1], m[0]))
    take(wd + rf"({_MN})\.?\s+(?:the )?(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(\d{{4}}))?", lambda m: explicit(int(m[3]), _MONTH[m[2]], m[4], m[1], m[0]))
    if explicit_only:
        return [hit for _, hit in sorted(hits, key=lambda h: h[0])]

    take(r"apres[- ]?demain|(?:the )?day after tomorrow|ba3d ghou?dwa|baad ghou?dwa|بعد غدا?|بعد غدوة", lambda m: today + timedelta(days=2))
    take(r"demain|tomorrow|tmrw|ghou?dwa|غدا|غدوة|بكرة", lambda m: today + timedelta(days=1))
    take(r"aujourd'? ?hui|today|tonight|(?:e)?lyoum(?:a)?|اليوم", lambda m: today)
    take(r"hier|yesterday|(?:el)?bere7|lbera7|البارح|امس", lambda m: today - timedelta(days=1))
    number = lambda raw: int(raw) if raw.isdigit() else _NUM[raw]  # noqa: E731
    take(rf"(?:dans|in|ba3d|بعد) {_N} (?:jours?|days?|eyem|ayem|nhar|يوم|ايام)", lambda m: today + timedelta(days=number(m[1])))
    take(rf"(?:dans|in|ba3d|بعد) {_N} (?:semaines?|weeks?|jma3|jom3at|اسابيع|اسبوع)", lambda m: today + timedelta(weeks=number(m[1])))

    take(rf"(?:la )?semaine {_NEXT}|next week|el jom3a {_NEXT}|jom3a {_NEXT}|(?:ا?ل?اسبوع) {_NEXT}", span(monday + timedelta(days=7), monday + timedelta(days=13)))
    take(r"cette semaine|this week|hal jom3a|هذا الاسبوع", span(today, monday + timedelta(days=6)))
    take(r"(?:ce |this |the )?week[- ]?end", span(max(today, monday + timedelta(days=5)), monday + timedelta(days=6)))

    def weekday_number(m: re.Match[str]) -> DateHit | None:  # "mercredi 13"
        found = _month_day(int(m[2]), today)
        return found and DateHit(m[0], found, found, weekday_mismatch=found.weekday() != _WEEKDAY[m[1]])  # type: ignore[return-value]

    take(rf"({_WD}),? (?:le |the |el )?(\d{{1,2}})(?:st|nd|rd|th)?(?! ?(?:\d|h|:|/|am|pm|heures))", weekday_number)

    def weekday(m: re.Match[str]) -> DateHit:
        found = today + timedelta(days=(_WEEKDAY[m["d"]] - today.weekday() - 1) % 7 + 1)
        said_next = bool(m["n1"] or m["n2"])
        return DateHit(m[0], found, found, alternative=found + timedelta(days=7) if said_next and found <= monday + timedelta(days=6) else None)

    take(rf"(?:(?P<n1>next) )?(?P<d>{_WD})(?: (?P<n2>{_NEXT}))?", weekday)
    take(r"(?:le|the|on the|nhar) (\d{1,2})(?:er|st|nd|rd|th)?(?! ?(?:\d|h|:|heures|dt|tnd|dinars|mois|months))", lambda m: _month_day(int(m[1]), today))
    return [hit for _, hit in sorted(hits, key=lambda h: h[0])]


_GREETING = r"good (?:morning|afternoon|evening)|sbe7 el ?khir|sbah el ?khir|صباح الخير|مساء الخير"
_PARTS = (
    ("afternoon", r"apres[- ]midi|aprem|afternoon|(?:la|el|fel)? ?3chiya|la3chiya|l3chiya|fel3chiya|العشية|عشية|بعد الظهر"),
    ("evening", r"soir|soiree|fin de journee|evening|ellil|المساء|مساء"),
    ("morning", r"matin|matinee|morning|(?:e|a)?s?sbe7|(?:e|a)?s?sbah|الصباح|صباحا|صباح"),
)


def resolve_part_of_day(text: str) -> str | None:
    folded = re.sub(_GREETING, " ", fold(text))
    return next((part for part, words in _PARTS if re.search(rf"(?<!\w)(?:{words})(?!\w)", folded)), None)


def resolve_time(text: str) -> str | None:
    """The first clock time of the text as HH:MM ("10h30", "10:30", "3 pm", "m3a 10", "الساعة 10")."""
    folded = fold(text)
    if m := re.search(r"(?<![\d/])(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.|p\.m\.)(?!\w)", folded):
        hour, minute = int(m[1]) % 12 + (12 if m[3].startswith("p") else 0), int(m[2] or 0)
    elif m := (re.search(r"(?<![\d/])(\d{1,2}) ?(?:h|:|heures?) ?(\d{2})?(?!\w)", folded) or re.search(r"(?<!\w)(?:m3a|at|vers|a|الساعة) (?:el |l |les )?(\d{1,2})()(?![\w/:]| ?(?:jan|fev|feb|mar|avr|apr|jui|jun|jul|aou|aug|sep|oct|nov|dec|jours|days))", folded)):
        hour, minute = int(m[1]), int(m[2] or 0)
        if 1 <= hour <= 7:  # "m3a 3": the clinic is closed at night, so this means the afternoon
            hour += 12
    else:
        return None
    return f"{hour:02d}:{minute:02d}" if hour < 24 and minute < 60 else None
