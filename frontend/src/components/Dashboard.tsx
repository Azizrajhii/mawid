import { ChevronLeft, ChevronRight, PhoneCall } from 'lucide-react'
import type { Appointment, DashboardData } from '../api'
import { Calendar } from './Calendar'

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`))
export const CHANNEL = { web: 'Web chat', whatsapp: 'WhatsApp', desk: 'Front desk' }

interface Props { data: DashboardData | null; failed: boolean; day: string; highlight: string | null; onDay: (day: string) => void; onRetry: () => void }

export function Dashboard({ data, failed, day, highlight, onDay, onRetry }: Props) {
  if (!data) {
    return (
      <section aria-label="Clinic dashboard" className="grid h-full min-h-80 place-items-center text-muted">
        {failed ? <div className="text-center"><p>The agenda could not be loaded.</p><button onClick={onRetry} className="mt-3 min-h-11 rounded-xl border border-line-strong bg-surface px-4 font-semibold text-text">Try again</button></div> : <p>Loading the agenda…</p>}
      </section>
    )
  }
  const info = data.week.find((d) => d.date === day)
  const nav = 'grid size-10 place-items-center rounded-xl border border-line-strong bg-surface hover:bg-surface-3'
  return (
    <section aria-label="Clinic dashboard" className="flex flex-col gap-4 p-4 lg:h-full lg:min-h-0 lg:p-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Clinic dashboard</h2>
          <p className="text-sm text-muted">{failed ? 'Connection lost, trying again' : 'Live. Names are masked, except on your own bookings.'}</p>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          <Stat label="Visits today" value={data.stats.today} />
          <Stat label="Booked today, web" value={data.stats.web} />
          <Stat label="Booked today, WhatsApp" value={data.stats.whatsapp} />
          <Stat label="No-shows (sample figure)" value="4%" />
        </dl>
      </div>

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 xl:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div className="flex min-h-0 flex-col rounded-3xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5">
            <h3 className="font-semibold" data-testid="day-title">{format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
            <div className="flex gap-1.5">
              <button className={nav} aria-label="Previous week" onClick={() => onDay(addDays(data.week[0].date, -7))}><ChevronLeft className="size-5" aria-hidden /></button>
              <button className="min-h-10 rounded-xl border border-line-strong bg-surface px-3 text-sm font-semibold hover:bg-surface-3" onClick={() => onDay(data.today)}>Today</button>
              <button className={nav} aria-label="Next week" onClick={() => onDay(addDays(data.week[0].date, 7))}><ChevronRight className="size-5" aria-hidden /></button>
            </div>
          </div>
          <div className="grid grid-cols-6 gap-1 px-3 py-3" role="group" aria-label="Day">
            {data.week.map((d) => {
              const on = d.date === day
              return (
                <button key={d.date} aria-pressed={on} aria-label={`${format(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.closed ? 'closed' : `${d.count} appointments`}`} onClick={() => onDay(d.date)}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-xl text-sm leading-tight transition-colors ${on ? 'bg-accent text-on-accent' : 'hover:bg-surface-3'}`}>
                  <span className="font-semibold">{format(d.date, { weekday: 'short' })} {format(d.date, { day: 'numeric' })}</span>
                  <span className={`text-xs ${on ? '' : 'text-muted'}`}>{d.closed ? 'closed' : `${d.count} visits`}</span>
                </button>
              )
            })}
          </div>
          {!info || info.closed ? (
            <p className="grid min-h-60 flex-1 place-items-center px-6 text-center text-muted">Closed{info?.holiday ? ` for ${info.holiday}` : ''}</p>
          ) : (
            <Calendar data={data} day={day} highlight={highlight} />
          )}
        </div>

        <div className="grid min-h-0 content-start gap-4 sm:grid-cols-2 xl:grid-cols-1 xl:grid-rows-[minmax(0,1fr)_auto]">
          <section className="flex min-h-0 flex-col rounded-3xl border border-line bg-surface" aria-labelledby="today-title">
            <h3 id="today-title" className="px-4 pb-2 pt-3.5 font-semibold">Today's visits</h3>
            {data.today_list.length ? (
              <ul className="max-h-72 overflow-y-auto px-4 pb-3 xl:max-h-none" tabIndex={0} aria-labelledby="today-title">
                {data.today_list.map((a) => <TodayRow key={a.key} a={a} past={`${a.date}T${a.end}` < data.now} doctor={data.practitioners.find((p) => p.id === a.practitioner_id)!.name} />)}
              </ul>
            ) : <p className="px-4 pb-4 text-sm text-muted">No visits today.</p>}
          </section>
          <section className="rounded-3xl border border-line bg-surface p-4" aria-labelledby="tasks-title">
            <h3 id="tasks-title" className="mb-2 font-semibold">To call back</h3>
            {data.tasks.length ? (
              <ul className="grid max-h-52 gap-2.5 overflow-y-auto" tabIndex={0} aria-labelledby="tasks-title">
                {data.tasks.map((t) => (
                  <li key={t.id} className={`flex gap-2.5 text-sm ${t.mine ? 'text-accent-text' : ''}`}>
                    <PhoneCall className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0">
                      <span className="block break-words leading-snug">{t.reason}</span>
                      <span className="text-muted">{t.phone ?? 'No number yet'}, {t.created_at.slice(11, 16)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Nobody is waiting for a call.</p>}
          </section>
        </div>
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums leading-tight">{value}</dd>
    </div>
  )
}

function TodayRow({ a, past, doctor }: { a: Appointment; past: boolean; doctor: string }) {
  return (
    <li className={`flex gap-3 border-t border-line py-2 text-sm first:border-t-0 ${a.mine ? 'font-medium text-accent-text' : ''}`}>
      <span className={`w-11 shrink-0 font-semibold tabular-nums ${past ? 'text-muted' : ''}`}>{a.start}</span>
      <span className="min-w-0">
        <span className={`block truncate ${past ? 'text-muted' : ''}`}>{a.service}</span>
        <span className="block truncate text-muted">{a.patient}, {doctor}</span>
      </span>
    </li>
  )
}
