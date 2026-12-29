from datetime import date

import pytest

from app.agent.dates import resolve, resolve_part_of_day, resolve_time
from app.agent.language import detect, fmt_datetime
from app.agent.safety import classify

TODAY = date(2027, 1, 5)  # a Tuesday


@pytest.mark.parametrize(("text", "start", "end"), [
    ("demain", "01-06", None), ("tomorrow morning", "01-06", None), ("ghodwa la3chiya", "01-06", None), ("غدا صباحا", "01-06", None), ("غدوة", "01-06", None),
    ("ba3d ghodwa", "01-07", None), ("après-demain", "01-07", None), ("the day after tomorrow", "01-07", None), ("بعد غد", "01-07", None),
    ("aujourd'hui", "01-05", None), ("aujourd’hui", "01-05", None), ("lyoum", "01-05", None), ("اليوم", "01-05", None),
    ("lundi prochain", "01-11", None), ("next monday", "01-11", None), ("nhar el khmis", "01-07", None), ("يوم الخميس", "01-07", None),
    ("mardi", "01-12", None),  # said on a Tuesday: next week's
    ("nhar jom3a", "01-08", None), ("el jom3a ejjeya", "01-11", "01-17"),
    ("next week in the morning", "01-11", "01-17"), ("la semaine prochaine", "01-11", "01-17"), ("الأسبوع القادم", "01-11", "01-17"),
    ("cette semaine", "01-05", "01-10"), ("ce week-end", "01-09", "01-10"),
    ("mardi 12 janvier", "01-12", None), ("le 12 janvier à 10h30", "01-12", None), ("January 12th", "01-12", None), ("12/01", "01-12", None), ("12/01/2027", "01-12", None),
    ("2027-01-12", "01-12", None), ("12 جانفي", "01-12", None), ("le 14", "01-14", None), ("mercredi 13", "01-13", None), ("samedi 9h", "01-09", None), ("on the 14th", "01-14", None),
    ("dans 3 jours", "01-08", None), ("in two weeks", "01-19", None), ("ba3d 3 eyem", "01-08", None),
    ("hier", "01-04", None), ("le 2 janvier", "01-02", None),
])
def test_dates(text, start, end):
    hits = resolve(text, TODAY)
    assert len(hits) == 1, hits
    assert (hits[0].start, hits[0].end) == (date.fromisoformat(f"2027-{start}"), date.fromisoformat(f"2027-{end or start}"))


def test_dates_special_cases():
    assert resolve("le 2 janvier", date(2026, 12, 29))[0].start == date(2027, 1, 2)
    assert resolve("next thursday", TODAY)[0].alternative == date(2027, 1, 14)
    assert resolve("thursday", TODAY)[0].alternative is None
    assert resolve("lundi 12 janvier", TODAY)[0].weekday_mismatch
    assert [h.start.day for h in resolve("pas lundi, plutôt mercredi", TODAY)] == [11, 6]
    assert resolve("mon numéro est le 20 123 456", TODAY) == []
    assert resolve("31/02", TODAY) == [] and resolve("bonjour", TODAY) == []


@pytest.mark.parametrize(("text", "time"), [
    ("à 10h30", "10:30"), ("10:30", "10:30"), ("vers 15h", "15:00"), ("3pm", "15:00"), ("at 9 am", "09:00"), ("m3a 10", "10:00"), ("m3a 3", "15:00"),
    ("الساعة 10", "10:00"), ("12 janvier", None), ("20 123 456", None), ("bonjour", None),
])
def test_times(text, time):
    assert resolve_time(text) == time


@pytest.mark.parametrize(("text", "part"), [
    ("demain matin", "morning"), ("Good morning, I'd like a cleaning", None), ("cet après-midi", "afternoon"), ("ghodwa la3chiya", "afternoon"),
    ("في الصباح", "morning"), ("صباح الخير", None), ("en fin de journée", "evening"), ("ghodwa essbe7", "morning"),
])
def test_part_of_day(text, part):
    assert resolve_part_of_day(text) == part


@pytest.mark.parametrize(("text", "lang"), [
    ("Bonjour, je voudrais un rendez-vous", "fr"), ("I'd like to book a cleaning tomorrow", "en"), ("9addech el détartrage?", "derja"),
    ("n7eb rendez-vous ghodwa", "derja"), ("أريد موعدا غدا", "ar"), ("Tarifs", "fr"), ("What are your prices?", "en"), ("aslema, nheb na7i dharsa", "derja"),
    ("Prendre RDV", "fr"), ("Book a cleaning", "en"), ("Horaires", "fr"),
])
def test_detect(text, lang):
    assert detect(text) == lang


def test_detect_keeps_the_conversation_language():
    assert detect("10:30", "en") == "en" and detect("Sami Demo, 20 123 456", "ar") == "ar" and detect("à 10h", "en") in ("fr", "en")


def test_format():
    from datetime import datetime
    assert fmt_datetime(datetime(2027, 1, 12, 10, 30), "fr") == "mardi 12 janvier à 10:30"


@pytest.mark.parametrize(("text", "level"), [
    ("J'ai du mal à respirer", "emergency"), ("I can't breathe properly", "emergency"), ("ma nnajemch netnaffes", "emergency"), ("عندي ضيق في التنفس", "emergency"),
    ("ça saigne beaucoup et ça ne s'arrête pas", "emergency"), ("heavy bleeding after the extraction", "emergency"), ("mon visage est très gonflé", "emergency"),
    ("my whole face is swollen", "emergency"), ("wejhi menfou5 barcha", "emergency"), ("j'ai eu un accident de voiture, ma dent bouge", "emergency"), ("وجهي منتفخ", "emergency"),
    ("je n'arrive plus à respirer", "emergency"), ("j'arrive pas à respirer", "emergency"), ("my throat is closing up", "emergency"), ("I'm bleeding non stop", "emergency"),
    ("le sang ne s'arrête pas", "emergency"), ("I got punched in the face", "emergency"), ("wejhi mnaffa5", "emergency"), ("breathing is difficult", "emergency"), ("ما نجمش نتنفس", "emergency"),
    ("my tooth is killing me", "urgent"), ("ma dent me lance", "urgent"), ("painful gum", "urgent"), ("ça me fait super mal", "urgent"),
    ("Do you treat pain?", None), ("je cherche un dentiste sans douleur", None), ("je ne peux pas venir demain", None), ("I can't come tomorrow", None),
    ("j'ai très mal aux dents", "urgent"), ("I have a terrible toothache", "urgent"), ("senni touja3 barcha", "urgent"), ("ضرسي يوجعني", "urgent"),
    ("ma gencive est gonflée", "urgent"), ("my gums are bleeding a bit", "urgent"), ("my son knocked out a tooth", "urgent"), ("عندي ألم في السن", "urgent"),
    ("quel antibiotique je peux prendre ?", "medication"), ("Can I take ibuprofen?", "medication"),
    ("le détartrage fait mal ?", None), ("Does teeth cleaning hurt?", None), ("est-ce que ça fait mal ?", None), ("Is whitening painful?", None),
    ("je voudrais un détartrage demain", None), ("n7eb nbadel el maw3ed", None), ("combien coûte une extraction ?", None), ("أريد موعدا يوم الخميس", None),
])
def test_safety(text, level):
    assert classify(text) == level
