import { holidays, opening_hours, practitioners } from '../../backend/data/clinic.json'
import type { DashboardData } from './api'
import { addDays, monday, tunisNow, weekday } from './format'

type DayKey = keyof typeof opening_hours
/** Opening and closing time, or undefined on a Sunday. */
export const hoursOn = (day: string) => opening_hours[weekday(day).slice(0, 3).toLowerCase() as DayKey] as string[] | undefined

/** Why the clinic is closed that day, or null when it is open. */
export function closedOn(day: string): { sunday: boolean; reason: string } | null {
  const holiday = holidays.find((h) => h.date === day)
  if (holiday) return { sunday: false, reason: holiday.name.en }
  return hoursOn(day) ? null : { sunday: true, reason: 'Sunday' }
}
export const closedText = (closed: { sunday: boolean; reason: string }) => (closed.sunday ? 'Closed on Sunday' : `Closed, ${closed.reason}`)

/** The first open day after `day`, and when the doors open. */
export function nextOpening(day: string): { date: string; time: string } {
  let date = addDays(day, 1)
  while (closedOn(date)) date = addDays(date, 1)
  return { date, time: hoursOn(date)![0] }
}

/** What the browser knows before the server answers: the date in Tunis, the open day shown first and the team. No hours and no visits. */
export function emptyWeek(asked?: string): Pick<DashboardData, 'now' | 'today' | 'day' | 'week' | 'practitioners' | 'appointments' | 'latest' | 'highlight'> {
  const today = tunisNow({ year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-')
  const time = tunisNow({ hour: '2-digit', minute: '2-digit' })
  const day = asked ?? (closedOn(today) || time >= hoursOn(today)![1] ? nextOpening(today).date : today)
  return {
    now: `${today}T${time}`, today, day, appointments: [], latest: [], highlight: null,
    week: [{ date: monday(day), closed: null, holiday: null, count: 0 }],
    practitioners: practitioners.map((p) => ({ id: p.id, name: p.name, initials: p.initials, role: p.role.en, windows: {} })),
  }
}
