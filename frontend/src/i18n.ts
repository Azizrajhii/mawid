import type { Lang } from './api'

type Key = 'confirm' | 'change' | 'keep' | 'cancelIt' | 'name' | 'phone' | 'with' | 'when' | 'price' | 'was' | 'address' | 'calendar' | 'dashboard' | 'booked' | 'moved' | 'cancelled' | 'min' | 'summary' | 'waiting' | 'check' | 'consent'

/** Labels inside the conversation follow the patient's language; the rest of the page is in English. */
export const labels: Record<Lang, Record<Key, string>> = {
  fr: { confirm: 'Confirmer', change: 'Modifier', keep: 'Garder', cancelIt: 'Oui, annuler', name: 'Nom', phone: 'Téléphone', with: 'Avec', when: 'Date', price: 'Prix', was: 'Avant', address: 'Adresse', calendar: 'Ajouter au calendrier', dashboard: "Voir dans l'agenda", booked: 'Rendez-vous réservé', moved: 'Rendez-vous déplacé', cancelled: 'Rendez-vous annulé', min: 'min', summary: 'Récapitulatif', waiting: 'En attente de votre oui', check: 'Une dernière vérification', consent: 'Rien ne change sans votre confirmation.' },
  en: { confirm: 'Confirm', change: 'Change', keep: 'Keep it', cancelIt: 'Yes, cancel', name: 'Name', phone: 'Phone', with: 'With', when: 'Date', price: 'Price', was: 'Was', address: 'Address', calendar: 'Add to calendar', dashboard: 'See it in the agenda', booked: 'Appointment booked', moved: 'Appointment moved', cancelled: 'Appointment cancelled', min: 'min', summary: 'Summary', waiting: 'Awaiting your yes', check: 'One last check', consent: 'Nothing changes until you confirm.' },
  ar: { confirm: 'تأكيد', change: 'تغيير', keep: 'الاحتفاظ به', cancelIt: 'نعم، إلغاء', name: 'الاسم', phone: 'الهاتف', with: 'مع', when: 'التاريخ', price: 'السعر', was: 'سابقا', address: 'العنوان', calendar: 'أضف إلى التقويم', dashboard: 'شاهده في الأجندة', booked: 'تم حجز الموعد', moved: 'تم تغيير الموعد', cancelled: 'تم إلغاء الموعد', min: 'دقيقة', summary: 'ملخص', waiting: 'في انتظار موافقتك', check: 'مراجعة أخيرة', consent: 'لن يتغير شيء قبل تأكيدك.' },
  derja: { confirm: 'Nconfirmi', change: 'Nbaddel', keep: 'Khallih', cancelIt: 'Ey, alghih', name: 'Esm', phone: 'Telifoun', with: 'M3a', when: 'Date', price: 'Prix', was: '9bal', address: 'Adresse', calendar: 'Zidou lel calendrier', dashboard: 'Chouf fel agenda', booked: 'Rendez-vous tsajjel', moved: 'Rendez-vous tbaddel', cancelled: 'Rendez-vous talgha', min: 'min', summary: 'Résumé', waiting: 'Nestannew fi kelmtek', check: 'Thabbet marra okhra', consent: 'Ma yetbaddel chay 9bal ma tconfirmi.' },
}

export const htmlLang: Record<Lang, string> = { fr: 'fr', en: 'en', ar: 'ar', derja: 'aeb-Latn' }
/** Dates are formatted by the browser, which knows no Derja. */
export const dateLocale: Record<Lang, string> = { fr: 'fr', en: 'en-GB', ar: 'ar-TN', derja: 'fr' }
