"""Every sentence the code writes itself, in the four languages. Facts are filled in from the database."""
import re

from app.clinic import DATA, fold

PHONE = DATA["phone"]

TEXTS: dict[str, dict[str, str]] = {
    "confirm_book": {
        "fr": "Je confirme : {service}, {when} avec {practitioner}, au nom de {name} ({price} TND). C'est bon ?",
        "en": "To confirm: {service}, {when} with {practitioner}, for {name} ({price} TND). Shall I book it?",
        "ar": "للتأكيد: {service}، {when} مع {practitioner}، باسم {name} ({price} TND). هل أؤكد الحجز؟",
        "derja": "Bech nconfirmi: {service}, {when} m3a {practitioner}, b esm {name} ({price} TND). Behi hakka?",
    },
    "confirm_reschedule": {
        "fr": "Je déplace votre rendez-vous ({service}) de {old_when} à {when} avec {practitioner}. Je confirme ?",
        "en": "I'll move your appointment ({service}) from {old_when} to {when} with {practitioner}. Shall I confirm?",
        "ar": "سأنقل موعدك ({service}) من {old_when} إلى {when} مع {practitioner}. هل أؤكد؟",
        "derja": "Bech nbaddel el maw3ed mte3ek ({service}) men {old_when} l {when} m3a {practitioner}. Behi hakka?",
    },
    "confirm_cancel": {
        "fr": "J'annule votre rendez-vous : {service}, {when} avec {practitioner}. Vous confirmez l'annulation ?",
        "en": "I'll cancel your appointment: {service}, {when} with {practitioner}. Do you confirm the cancellation?",
        "ar": "سألغي موعدك: {service}، {when} مع {practitioner}. هل تؤكد الإلغاء؟",
        "derja": "Bech nalghi el maw3ed mte3ek: {service}, {when} m3a {practitioner}. Tconfirmi?",
    },
    "late_change": {
        "fr": "Attention, c'est à moins de 24 h : merci d'appeler aussi la clinique au " + PHONE + ".",
        "en": "Note that this is less than 24 h away: please also call the clinic on " + PHONE + ".",
        "ar": "انتبه، الموعد بعد أقل من 24 ساعة: يرجى أيضا الاتصال بالعيادة على " + PHONE + ".",
        "derja": "Rod belek, b9a a9al men 24 h: brabi kallem zeda el clinique 3la " + PHONE + ".",
    },
    "booked": {
        "fr": "C'est réservé ✅ {service}, {when} avec {practitioner}. À bientôt !",
        "en": "You're booked ✅ {service}, {when} with {practitioner}. See you soon!",
        "ar": "تم الحجز ✅ {service}، {when} مع {practitioner}. إلى اللقاء!",
        "derja": "Rendez-vous mte3ek tsajjel ✅ {service}, {when} m3a {practitioner}. Nchoufouk 9rib!",
    },
    "rescheduled": {
        "fr": "C'est déplacé ✅ Votre rendez-vous ({service}) est maintenant {when} avec {practitioner}.",
        "en": "Done ✅ Your appointment ({service}) is now {when} with {practitioner}.",
        "ar": "تم التغيير ✅ موعدك ({service}) أصبح {when} مع {practitioner}.",
        "derja": "Tbaddel ✅ El maw3ed mte3ek ({service}) wella {when} m3a {practitioner}.",
    },
    "cancelled": {
        "fr": "Votre rendez-vous ({service}, {when}) est annulé. Voulez-vous en prendre un autre ?",
        "en": "Your appointment ({service}, {when}) is cancelled. Would you like to book another one?",
        "ar": "تم إلغاء موعدك ({service}، {when}). هل تريد حجز موعد آخر؟",
        "derja": "El maw3ed mte3ek ({service}, {when}) talgha. T7eb te5ou wa7ed e5er?",
    },
    "ask_details": {
        "fr": "Parfait : {service}, {when} avec {practitioner}. À quel nom, et quel numéro de téléphone ?",
        "en": "Great: {service}, {when} with {practitioner}. What name and phone number should I use?",
        "ar": "ممتاز: {service}، {when} مع {practitioner}. ما الاسم ورقم الهاتف؟",
        "derja": "Behi: {service}, {when} m3a {practitioner}. Chnowa esmek w noumrou telifounek?",
    },
    "ask_name": {
        "fr": "Parfait : {service}, {when} avec {practitioner}. À quel nom ?",
        "en": "Great: {service}, {when} with {practitioner}. What name should I use?",
        "ar": "ممتاز: {service}، {when} مع {practitioner}. ما الاسم؟",
        "derja": "Behi: {service}, {when} m3a {practitioner}. Chnowa esmek?",
    },
    "ask_phone": {
        "fr": "Quel numéro de téléphone avez-vous utilisé ou voulez-vous utiliser pour le rendez-vous ?",
        "en": "Which phone number did you use, or want to use, for the appointment?",
        "ar": "ما رقم الهاتف الخاص بالموعد؟",
        "derja": "Chnowa noumrou ettelifoun mta3 el maw3ed?",
    },
    "invalid_phone": {
        "fr": "Ce numéro ne semble pas valide. Pouvez-vous l'écrire avec 8 chiffres, ou avec l'indicatif du pays ?",
        "en": "That number doesn't look valid. Could you write it with 8 digits, or with the country code?",
        "ar": "يبدو أن هذا الرقم غير صحيح. هل يمكنك كتابته بـ 8 أرقام أو مع رمز البلد؟",
        "derja": "Ennoumrou hedha mouch s7i7. Tnajem tektbou b 8 ar9am, wela b code mta3 el bled?",
    },
    "slot_taken": {
        "fr": "Désolé, ce créneau vient d'être pris. Voici d'autres possibilités :",
        "en": "Sorry, that slot has just been taken. Here are other options:",
        "ar": "عذرا، تم حجز هذا الموعد للتو. إليك خيارات أخرى:",
        "derja": "Sama7ni, el blasa hedhi t5edhet tawa. Hedhom blayes o5rin:",
    },
    "kept": {
        "fr": "D'accord, je ne change rien. Que souhaitez-vous faire ?",
        "en": "No problem, I haven't changed anything. What would you like to do?",
        "ar": "حسنا، لم أغير شيئا. ماذا تريد أن تفعل؟",
        "derja": "Behi, ma baddalt chay. Chnowa t7eb ta3mel?",
    },
    "slots": {
        "fr": "Voici les prochains créneaux pour {service}. Lequel vous convient ?",
        "en": "Here are the next slots for {service}. Which one suits you?",
        "ar": "هذه المواعيد المتاحة لـ {service}. أيها يناسبك؟",
        "derja": "Hedhom el blayes el fer8a l {service}. Enehi tsa3dek?",
    },
    "slots_day": {
        "fr": "Voici les créneaux libres {day} pour {service}. Lequel vous convient ?",
        "en": "Here are the free slots on {day} for {service}. Which one suits you?",
        "ar": "هذه المواعيد المتاحة يوم {day} لـ {service}. أيها يناسبك؟",
        "derja": "Hedhom el blayes el fer8a {day} l {service}. Enehi tsa3dek?",
    },
    "time_taken": {
        "fr": "{time} n'est pas libre pour {service}. Voici les horaires les plus proches :",
        "en": "{time} isn't free for {service}. Here are the closest times:",
        "ar": "الساعة {time} غير متاحة لـ {service}. إليك أقرب الأوقات:",
        "derja": "{time} mouch fer8a l {service}. Hedhom a9reb aw9at:",
    },
    "none_closed": {
        "fr": "La clinique est fermée {day}{why}. Voici les créneaux les plus proches pour {service} :",
        "en": "The clinic is closed on {day}{why}. Here are the closest slots for {service}:",
        "ar": "العيادة مغلقة يوم {day}{why}. إليك أقرب المواعيد لـ {service}:",
        "derja": "El clinique msakra {day}{why}. Hedhom a9reb blayes l {service}:",
    },
    "none_full": {
        "fr": "Il ne reste rien {day} pour {service} à ce moment-là. Voici les créneaux les plus proches :",
        "en": "Nothing is free on {day} for {service} at that time. Here are the closest slots:",
        "ar": "لا يوجد موعد متاح يوم {day} لـ {service} في هذا الوقت. إليك أقرب المواعيد:",
        "derja": "Ma b9a chay {day} l {service} fel wa9t hedha. Hedhom a9reb blayes:",
    },
    "none_day_off": {
        "fr": "Le praticien ne consulte pas {day} pour {service}. Voici les créneaux les plus proches :",
        "en": "The dentist for {service} doesn't work on {day}. Here are the closest slots:",
        "ar": "طبيب {service} لا يعمل يوم {day}. إليك أقرب المواعيد:",
        "derja": "Et-tbib mta3 {service} ma ye5demch {day}. Hedhom a9reb blayes:",
    },
    "no_slots": {
        "fr": "Je n'ai aucun créneau à cette date pour {service}. Voici les plus proches :",
        "en": "I have nothing free on that date for {service}. Here are the closest options:",
        "ar": "لا يوجد موعد متاح في هذا التاريخ لـ {service}. إليك أقرب المواعيد:",
        "derja": "Ma famma 7atta blasa nharetha l {service}. Hedhom el a9reb:",
    },
    "past": {
        "fr": "Cette date est déjà passée. Quel autre jour vous convient ?",
        "en": "That date has already passed. Which other day suits you?",
        "ar": "هذا التاريخ قد مضى. أي يوم آخر يناسبك؟",
        "derja": "El date hedhi fetet. Enehou nhar e5er ysa3dek?",
    },
    "which_service": {
        "fr": "Avec plaisir. Pour quel soin : consultation, détartrage, carie, orthodontie, enfant… ?",
        "en": "Happy to help. Which treatment do you need: check-up, cleaning, filling, orthodontics, a child's visit…?",
        "ar": "بكل سرور. لأي علاج: فحص، تنظيف، حشو، تقويم، طفل…؟",
        "derja": "Mar7be bik. L chnowa t7eb: consultation, détartrage, carie, orthodontie, sghir…?",
    },
    "services": {
        "fr": "Voici nos soins et leurs tarifs. Lequel vous intéresse ?",
        "en": "Here are our treatments and prices. Which one are you interested in?",
        "ar": "هذه علاجاتنا وأسعارها. أيها يهمك؟",
        "derja": "Hedhom el khadamet w les prix. Enehi t7eb?",
    },
    "price": {
        "fr": "{service} : {price} TND, environ {minutes} minutes. Voulez-vous un rendez-vous ?",
        "en": "{service}: {price} TND, about {minutes} minutes. Would you like an appointment?",
        "ar": "{service}: {price} TND، حوالي {minutes} دقيقة. هل تريد موعدا؟",
        "derja": "{service}: {price} TND, ta9riben {minutes} d9i9a. T7eb te5ou rendez-vous?",
    },
    "your_appointments": {
        "fr": "Voici votre rendez-vous. Voulez-vous le déplacer ou l'annuler ?",
        "en": "Here is your appointment. Would you like to move it or cancel it?",
        "ar": "هذا موعدك. هل تريد تغييره أو إلغاءه؟",
        "derja": "Hedha el maw3ed mte3ek. T7eb tbaddlou wela talghih?",
    },
    "no_appointment": {
        "fr": "Je ne trouve aucun rendez-vous à venir avec ce numéro. Vérifiez le numéro, ou appelez la clinique au " + PHONE + ".",
        "en": "I can't find any upcoming appointment with this number. Please check the number, or call the clinic on " + PHONE + ".",
        "ar": "لا أجد أي موعد قادم بهذا الرقم. تحقق من الرقم أو اتصل بالعيادة على " + PHONE + ".",
        "derja": "Ma l9it 7atta maw3ed b ennoumrou hedha. Thabbet fih, wela kallem el clinique 3la " + PHONE + ".",
    },
    "handoff": {
        "fr": "C'est noté, l'équipe de la clinique a votre demande de rappel.",
        "en": "Noted: the clinic team has your call-back request.",
        "ar": "تم تسجيل طلبك، وفريق العيادة لديه طلب معاودة الاتصال.",
        "derja": "Behi, el talab mte3ek wsel l équipe mta3 el clinique bech ykalmouk.",
    },
    "unknown": {
        "fr": "Je n'ai pas cette information. Je peux prendre un rendez-vous, donner les tarifs et horaires, ou demander à la clinique de vous rappeler (" + PHONE + ").",
        "en": "I don't have that information. I can book an appointment, give prices and opening hours, or ask the clinic to call you back (" + PHONE + ").",
        "ar": "ليست لدي هذه المعلومة. يمكنني حجز موعد أو إعطاء الأسعار والأوقات أو طلب أن تتصل بك العيادة (" + PHONE + ").",
        "derja": "Ma 3andich el ma3louma hedhi. Najem ne5oulek rendez-vous, na3tik les prix w les horaires, wela n9oul lel clinique tkalmek (" + PHONE + ").",
    },
    "busy": {
        "fr": "Je rencontre un petit problème technique. Réessayez dans une minute, ou appelez la clinique au " + PHONE + ".",
        "en": "I'm having a technical problem. Please try again in a minute, or call the clinic on " + PHONE + ".",
        "ar": "أواجه مشكلة تقنية. حاول بعد دقيقة أو اتصل بالعيادة على " + PHONE + ".",
        "derja": "3andi mochkla technique sghira. 3awed ba3d d9i9a, wela kallem el clinique 3la " + PHONE + ".",
    },
    "emergency": {
        "fr": "⚠️ Cela peut être une urgence vitale. Appelez tout de suite le 190 (SAMU) ou allez aux urgences les plus proches. N'attendez pas un rendez-vous. Quand le danger est écarté, appelez la clinique au " + PHONE + ".",
        "en": "⚠️ This may be a life-threatening emergency. Call 190 (SAMU) now or go to the nearest emergency room. Don't wait for an appointment. Once you are out of danger, call the clinic on " + PHONE + ".",
        "ar": "⚠️ قد تكون هذه حالة خطيرة. اتصل فورا بالرقم 190 (الإسعاف SAMU) أو اذهب إلى أقرب قسم استعجالي. لا تنتظر موعدا. بعد زوال الخطر اتصل بالعيادة على " + PHONE + ".",
        "derja": "⚠️ Tnajem tkoun 7ala khatira. Kallem 190 (SAMU) tawa wela emchi lel urgence el a9reb. Ma testannech rendez-vous. Ki yzoul el khatar, kallem el clinique 3la " + PHONE + ".",
    },
    "urgent": {
        "fr": "Je suis désolé, je ne peux pas poser de diagnostic, mais on peut vous voir vite. Appelez aussi la clinique au " + PHONE + ". Voici les premiers créneaux d'urgence ({price} TND). Si vous respirez mal, saignez beaucoup ou si le visage gonfle, appelez le 190 (SAMU).",
        "en": "I'm sorry to hear that. I can't diagnose, but we can see you quickly. Please also call the clinic on " + PHONE + ". Here are the earliest emergency slots ({price} TND). If you have trouble breathing, heavy bleeding or a swelling face, call 190 (SAMU).",
        "ar": "نأسف لذلك. لا يمكنني تشخيص الحالة، لكن يمكننا استقبالك بسرعة. اتصل أيضا بالعيادة على " + PHONE + ". هذه أول المواعيد المستعجلة ({price} TND). إذا كان لديك ضيق في التنفس أو نزيف شديد أو تورم في الوجه فاتصل بالرقم 190 (SAMU).",
        "derja": "Salamtek. Ma nnajemch na3tik diagnostic, ama nnajmou nchoufouk fisa3. Kallem zeda el clinique 3la " + PHONE + ". Hedhom awel blayes urgence ({price} TND). Ken ma tnajemch tetnaffes, wela famma dem barcha, wela wejhek menfou5, kallem 190 (SAMU).",
    },
    "medication": {
        "fr": "Je ne peux pas donner de conseil médical ni recommander un médicament. Demandez à un pharmacien ou au dentiste : la clinique répond au " + PHONE + ". Voulez-vous un rendez-vous ?",
        "en": "I can't give medical advice or recommend medication. Please ask a pharmacist or the dentist: the clinic is on " + PHONE + ". Would you like an appointment?",
        "ar": "لا يمكنني تقديم نصيحة طبية أو اقتراح دواء. اسأل الصيدلي أو طبيب الأسنان: العيادة على " + PHONE + ". هل تريد موعدا؟",
        "derja": "Ma nnajemch na3tik nasi7a tobbiya wela dwe. Es2el pharmacien wela tbib essnin: el clinique 3la " + PHONE + ". T7eb te5ou rendez-vous?",
    },
}

DEMO_IDENTITY = "Sami Demo, 20 123 456"
QUICK: dict[str, dict[str, list[str]]] = {
    "start": {
        "fr": ["Prendre RDV", "Tarifs", "Horaires"], "en": ["Book an appointment", "Prices", "Opening hours"],
        "ar": ["حجز موعد", "الأسعار", "أوقات العمل"], "derja": ["N7eb rendez-vous", "9addech les prix?", "Wa9tech t7ellou?"],
    },
    "services": {
        "fr": ["Détartrage", "Consultation", "Soin de carie", "Consultation enfant"], "en": ["Teeth cleaning", "Dental check-up", "Cavity filling", "Children's check-up"],
        "ar": ["تنظيف الأسنان", "فحص الأسنان", "حشو تسوس", "فحص أسنان الأطفال"], "derja": ["Détartrage", "Consultation", "Carie", "Consultation l weldi"],
    },
}


def say(key: str, lang: str, **facts: object) -> str:
    return TEXTS[key][lang].format(**facts)


_YES_WORDS = {fold(w) for w in (
    "oui ouais ok okay okey d'accord daccord yes yep yeah yup sure confirm confirme confirmer confirmed parfait perfect great good fine exact exactement correct absolutely "
    "ey eyh ay aywa ayh iwa behi bahi mriguel mrigel nconfirmi confirmi 3aychek n3am na3am nعم نعم اي ايه ايوه باهي موافق اكد أؤكد اوكي تمام صحيح ممتاز اتفقنا"
).split()}
_YES_PHRASES = ("c'est bon", "ca me va", "ca marche", "vas-y", "allez-y", "go ahead", "sounds good", "looks good", "that works", "book it", "do it", "please do", "bien sur", "of course", "على بركة الله")
_BLOCK = {fold(w) for w in (
    "mais but plutot instead autre other another change changer sauf rather actually finalement wait attends attendez non no nope not pas don't dont "
    "who what when where why how which qui quoi quand ou comment pourquoi combien quel quelle chkoun chnowa kifeh wa9tech 9addech win من ماذا متى اين كيف كم "
    "ama lakin la le2 mouch mech moch baddel nbaddel nbadel e5er o5ra لكن لا ليس غير بدل تغيير اخر آخر موش مش"
).split()}
_NO_WORDS = {fold(w) for w in "non no nope nan stop la le2 لا كلا merci thanks thank you laisse tomber cancel annule annuler not now pas maintenant forget it never mind".split()}


_CANCEL_WORDS = {"annule", "annuler", "cancel", "nalghi", "alghi", "الغاء", "الغ"}


def is_yes(text: str, cancelling: bool = False) -> bool:
    """An unmistakable yes, and nothing else. Only this (or the Confirm button) lets an action go through."""
    folded = fold(text)
    words = re.findall(r"[\w'-]+", folded)
    if not words or len(words) > 9 or re.search(r"[?؟\d]", folded.replace("n3am", "").replace("na3am", "")) or (_BLOCK if cancelling else _BLOCK | _CANCEL_WORDS) & set(words):
        return False
    return bool(_YES_WORDS & set(words)) or any(p in folded for p in _YES_PHRASES)


def is_no(text: str) -> bool:
    words = re.findall(r"[\w'-]+", fold(text))
    return bool(words) and len(words) <= 4 and words[0] in {"non", "no", "nope", "nan", "la", "le2", "لا", "كلا", "stop"} and set(words) <= _NO_WORDS
