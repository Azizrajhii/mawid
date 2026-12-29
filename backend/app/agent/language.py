"""Language detection (French, English, Arabic, Latin-script Derja) and localized dates."""
import re
from datetime import date, datetime

from app.clinic import fold

LANGS = ("fr", "en", "ar", "derja")
_WORDS = {
    "fr": "je j'ai le les un une des du de pour est et bonjour bonsoir salut voudrais veux quel quels quelle quelles avec prendre rendez vous mon ma mes votre vos vous ou oui non merci demain matin combien coute prix tarifs horaires annuler deplacer jeudi vendredi mardi lundi mercredi samedi dimanche prochain semaine s'il plait c'est dans etes ouvert dent dents plutot finalement ca au aux sur il elle peut on en",
    "en": "i i'm i'd the an is are for what when how much do does you your my with want would like to book appointment hello hi hey thanks thank yes no please tomorrow morning afternoon next week cancel move change tooth teeth can could have need it's which on at in of and monday tuesday wednesday thursday friday saturday sunday price open instead actually prefer me book cleaning check whitening filling braces show prices hours find see available slot person speak human",
    "derja": "nheb nhib n7eb n7ib chnowa chnia chneya chnouma ghodwa ghoudwa lyoum elyoum barcha behi mta3 mte3 famma fama famech kifeh kifech kifah 9addech gaddech aslema 3aslema nhar sbah sbe7 bech bach nji 3andi 3andkom 3andek win winkom wa9tech waqtech rani mouch mech walla wela wala ena enti brabi yezzi ey eyh aya yaatik ya3tik taw tawa snini senni dharsa mawid maw3ed nbadel nbaddel nalghi na7i 3la fel mel khater ama kan khmis tnin thleth erb3a jom3a sebt a7ad m3a tnajem nnajem najem hak hadhika",
}
_WORDS_SETS = {lang: set(words.split()) for lang, words in _WORDS.items()}
_NOT_DERJA = re.compile(r"\d+(h\d*|am|pm|st|nd|rd|th|e|er|dt|tnd|min|j)$")
_DERJA_DIGITS = re.compile(r"[a-z]+[235789][a-z']*|[35789][a-z']{2,}")

WEEKDAYS = {
    "fr": ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"),
    "en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
    "ar": ("الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"),
    "derja": ("nhar ethnin", "nhar ethleth", "nhar lerb3a", "nhar el khmis", "nhar ejjom3a", "nhar essebt", "nhar el a7ad"),
}
MONTHS = {
    "fr": ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"),
    "en": ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"),
    "ar": ("جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"),
}
MONTHS["derja"] = MONTHS["fr"]
_AT = {"fr": "à", "en": "at", "ar": "على الساعة", "derja": "m3a"}


def detect(text: str, previous: str | None = None) -> str:
    """The language of a message. Neutral messages ("10:30", a name) keep the conversation's language."""
    arabic, latin = len(re.findall(r"[\u0600-\u06ff]", text)), len(re.findall(r"[a-zA-ZÀ-ÿ]", text))
    if arabic > latin:
        return "ar"
    tokens = re.findall(r"[a-z0-9']+", fold(text))
    scores = {lang: float(sum(t in words for t in tokens)) for lang, words in _WORDS_SETS.items()}
    scores["derja"] = 2 * scores["derja"] + 2 * sum(1 for t in tokens if t not in _WORDS_SETS["derja"] and _DERJA_DIGITS.fullmatch(t) and not _NOT_DERJA.match(t))
    if previous in scores:
        scores[previous] += 0.5
    best = max(scores, key=lambda lang: scores[lang])
    return best if scores[best] >= 1 else previous or "fr"


def fmt_date(day: date, lang: str) -> str:
    return f"{WEEKDAYS[lang][day.weekday()]} {day.day} {MONTHS[lang][day.month - 1]}"


def fmt_datetime(at: datetime, lang: str) -> str:
    return f"{fmt_date(at.date(), lang)} {_AT[lang]} {at:%H:%M}"


def fmt_name(names: dict[str, str], lang: str) -> str:
    """A localized name from clinic.json. Derja speakers use the French names of treatments."""
    return names.get("fr" if lang == "derja" else lang, names["fr"])
