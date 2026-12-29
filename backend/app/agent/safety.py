"""Health red flags, detected in code so the safety replies never depend on the model."""
import re

from app.clinic import fold

_SWELL = r"(?:gonfl\w*|enfle\w*|swell\w*|swollen|menfou\w*|manfou\w*|nafkh\w*|منفوخ\w*|تورم\w*|متورم\w*|منتفخ\w*|انتفاخ\w*)"
_BLEED = r"(?:saign\w*|hemorrag\w*|hemorrhag\w*|bleed\w*|dem|damm|نزيف|دم|ينزف|تنزف)"
_NEAR = r".{0,40}"


def _both(a: str, b: str) -> str:
    return rf"\b{a}\b{_NEAR}\b{b}\b|\b{b}\b{_NEAR}\b{a}\b"


_EMERGENCY = re.compile("|".join((
    r"\b(?:mal|peine|difficultes?|gene) (?:a|pour) (?:bien )?respirer|respire (?:mal|plus|difficilement)|etouff\w+|suffo\w+",
    r"\b(?:can't|cannot|cant|can not|hard to|trouble|difficulty|struggling to|unable to)\b.{0,15}\bbreath\w*|chok(?:e|ing)\b|short of breath",
    r"\bma ?(?:nn?ajemch|n[ea]jmch|najamch|yn[ea]jemch).{0,15}\bn?y?etnaff?es|dhi9 (?:fel )?(?:nafs|tanaffos)",
    r"ضيق (?:في )?(?:ال)?تنفس|صعوبة (?:في )?(?:ال)?تنفس|(?:لا|ما).{0,15}(?:اتنفس|التنفس|نتنفس)|اختنق\w*",
    _both(_BLEED, r"(?:beaucoup|abondant\w*|abondamment|fort\w*|arrete pas|s'arrete plus|heav\w*|a lot|lots|won't stop|doesn't stop|not stop\w*|non-?stop|barcha|ma (?:7abech|7abch|yw?a9efch|w9efch).*|غزير|لا يتوقف|بشدة|برشا)"),
    _both(_SWELL, r"(?:visage|face|facial\w*|cou|neck|gorge|throat|oeil|yeux|eyes?|wejh\w*|wajh\w*|وجه\w*|الوجه|رقبة\w*|الرقبة)"),
    r"\btrauma\w*|\baccident\b|choc violent|(?:machoire|jaw).{0,20}(?:casse\w*|fractur\w*|broken)|(?:broken|fractured) jaw|\bhit in the (?:face|mouth)|coup (?:au|dans le) visage",
    r"perdu connaissance|evanoui\w*|unconscious|passed out|faint(?:ed|ing)|حادث|فقد الوعي|اغمي",
)))
_NOT_A_COMPLAINT = re.compile("|".join((
    r"\b(?:does|will|would|is|do|did)\b.{0,40}\b(?:hurt|painful|pain)\b",
    r"fait[- ](?:il|elle|ca)[- ]mal|(?:est[- ]ce que|ca|cela|le \w+|l'\w+|un \w+) fait (?:tres |vraiment )?mal ?\?|(?:sans|without|no|pas de|aucune) (?:douleur|pain)|pain[- ]?(?:less|free)",
    r"(?:youja3|touja3) (?:walla|wela|wala) le?a?|هل.{0,30}(?:مؤلم|يوجع|يؤلم)",
)))
_URGENT = re.compile("|".join((
    r"\bj'ai (?:\w+ )?mal\b|\bmal (?:de|aux?|a la|a une|a ma) dents?|me fait (?:\w+ )?mal|douleurs?\b|rage de dents?|abces|\babscess",
    r"tooth ?ache|\bhurts?\b|\bhurting\b|\bin (?:\w+ )?pain\b|\bpain\b|\baching\b",
    r"\b(?:t|y|n)?ew?ou?ja3\w*|\btouja3\w*|\bwji3a\b|\bwja3\w*|\b[ty]ouji3\w*|\bdharbetni senni",
    r"(?:ال)?(?<!\w)الم(?!\w)|تؤلمني|يؤلمني|تولمني|يولمني|توجعني|يوجعني|وجع|وجيعة|الام|(?<!\w)خراج",
    rf"\b{_SWELL}|\b(?:saign\w*|bleed\w*)|نزيف|ينزف",
    r"dents? (?:est |s'est |a ete )?(?:cassee?s?|fracturee?|arrachee?|expulsee?|tombee)|(?:cass|perdu)\w* (?:une |ma |la |sa )?dent|(?:broken|broke|chipped|cracked|knocked[- ]out|lost)\b.{0,15}\b(?:tooth|teeth)|(?:tooth|teeth).{0,20}(?:broken|broke|chipped|cracked|knocked out|fell out)",
)))
_MEDICATION = re.compile(
    r"antibioti\w*|amoxicil\w*|ibuprof\w*|paracetamol|doliprane|aspirin\w*|anti-?inflammatoire\w*|painkiller\w*|anti-?douleur\w*"
    r"|(?:quel|quels|un|which|what|any) (?:medicament|medicine|medication|drug)s?|(?:chnowa|chnia|enehou|ana) (?:ed)?dwe|مضاد حيوي|مضادات حيوية|مسكن|اي دواء|ما الدواء"
)


def classify(text: str) -> str | None:
    """'emergency' (call 190), 'urgent' (earliest slot, call the clinic), 'medication' (no advice) or None."""
    folded = fold(text)
    if _EMERGENCY.search(folded):
        return "emergency"
    if _URGENT.search(_NOT_A_COMPLAINT.sub(" ", folded)):
        return "urgent"
    return "medication" if _MEDICATION.search(folded) else None
