import { holidays, opening_hours } from '../../backend/data/clinic.json'
import { addDays, weekday } from './format'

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
