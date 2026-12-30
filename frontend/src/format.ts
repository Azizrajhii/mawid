/** Every date and time on the site. Dates are plain `YYYY-MM-DD`, times are Tunis wall-clock times, as the API sends them. */
const noon = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`)
const formatter = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  return (iso: string) => f.format(noon(iso)).replaceAll(',', '')
}
/** Thursday 31 December */
export const longDate = formatter({ weekday: 'long', day: 'numeric', month: 'long' })
/** Thursday 31 December 2026 */
export const fullDate = formatter({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
/** 31 Dec */
export const shortDate = formatter({ day: 'numeric', month: 'short' })
/** Thu 31 Dec */
export const dayDate = formatter({ weekday: 'short', day: 'numeric', month: 'short' })
export const weekday = formatter({ weekday: 'long' })
export const weekdayShort = formatter({ weekday: 'short' })
export const dayNumber = formatter({ day: 'numeric' })

/** The same, in the language of a chat message. */
export const localDate = (iso: string, locale: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', numberingSystem: 'latn', ...options }).format(noon(iso))

/** "2026-12-29T14:31:00" gives "14:31" */
export const clock = (timestamp: string) => timestamp.slice(11, 16)
/** 29 Dec at 14:31 */
export const stamp = (timestamp: string) => `${shortDate(timestamp)} at ${clock(timestamp)}`
/** Wed 30 Dec 09:00 */
export const dayTime = (timestamp: string) => `${dayDate(timestamp)} ${clock(timestamp)}`

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const time = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export const addDays = (iso: string, n: number) => {
  const d = noon(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const isDate = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(noon(value).getTime()) && addDays(value, 0) === value
export const monday = (iso: string) => addDays(iso, -((noon(iso).getUTCDay() + 6) % 7))

/** The wall clock in Tunis, for messages written in this browser. */
export const tunisNow = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Tunis', ...options }).format(new Date())

export const count = (n: number, one: string, other = `${one}s`) => `${n} ${n === 1 ? one : other}`
/** Dr Amel */
export const shortName = (name: string) => name.split(' ').slice(0, 2).join(' ')

/** Labels for small blocks, by the English name the API sends. The full name is always in the accessible text. */
const SHORT: Record<string, string> = {
  'Dental check-up': 'Check-up', 'Teeth cleaning': 'Cleaning', 'Cavity filling (composite)': 'Filling', 'Simple extraction': 'Extraction', 'Root canal treatment': 'Root canal', 'Teeth whitening': 'Whitening',
  'Orthodontic consultation': 'Ortho exam', 'Braces adjustment': 'Braces', 'Dental aligner / night guard': 'Aligner', "Children's check-up": 'Child visit', 'Fissure sealant (child)': 'Sealant', 'Dental emergency visit': 'Emergency',
}
export const shortService = (name: string) => SHORT[name] ?? name
