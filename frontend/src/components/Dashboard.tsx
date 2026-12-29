import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Phone } from 'lucide-react'
import type { Appointment, DashboardData } from '../api'
import { Calendar } from './Calendar'

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`))
export const CHANNEL = {
  web: { label: 'Web chat', block: 'border-blue bg-blue-soft text-blue-ink', dot: 'bg-blue' },
  whatsapp: { label: 'WhatsApp', block: 'border-peach bg-peach-soft text-peach-ink', dot: 'bg-peach' },
  desk: { label: 'Front desk', block: 'border-mint bg-mint-soft text-mint-ink', dot: 'bg-mint' },
}

interface Props { data: DashboardData | null; failed: boolean; day: string; highlight: string | null; open: boolean; onDay: (day: string) => void; onRetry: () => void }

export function Dashboard({ data, failed, day, highlight, open, onDay, onRetry }: Props) {
  if (!data) {
    return (
      <section aria-label="Clinic dashboard" className="panel grid h-full min-h-80 place-items-center text-sm text-muted">
        {failed ? <div className="text-center"><p>The agenda could not be loaded.</p><button onClick={onRetry} className="btn mt-3">Try again</button></div> : <p>Loading the agenda…</p>}
      </section>
    )
  }
  const info = data.week.find((d) => d.date === day)
  const live = <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${failed ? 'bg-danger' : 'bg-mint ring-3 ring-mint/20'}`} />
  return (
    <section aria-label="Clinic dashboard" tabIndex={0} className="panel relative h-full overflow-y-auto overscroll-contain px-3 pb-3 lg:px-4.5">
      <div className="flex items-start justify-between gap-3 pt-4">
        <div>
          <p className="eyebrow flex flex-wrap items-center gap-2">{live} Live clinic view <span className="rounded bg-accent-soft px-1.5 py-0.5 text-accent-text">Fictional data</span></p>
          <h2 className="title mt-1.5 text-2xl">Clinic dashboard<span className="text-accent">.</span></h2>
          <p className="text-[0.8125rem] text-muted">{format(data.today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · names are masked, except on your own bookings</p>
        </div>
        <button className="btn shrink-0" onClick={() => onDay(data.today)}>Today</button>
      </div>

      <dl className="my-4 grid grid-cols-3 gap-2">
        <Stat label="Visits today" value={data.stats.today} note="All practitioners" />
        <Stat label="Web chat" value={data.stats.web} note="Booked today" dot={CHANNEL.web.dot} />
        <Stat label="WhatsApp" value={data.stats.whatsapp} note="Booked today" dot={CHANNEL.whatsapp.dot} />
      </dl>

      <div className="mb-2.5 flex items-center gap-1.5">
        <Heading title="Weekly overview">Visits by day</Heading>
        <button className="icon-button ms-auto" aria-label="Previous week" onClick={() => onDay(addDays(data.week[0].date, -7))}><ChevronLeft className="size-[1.125rem]" aria-hidden /></button>
        <button className="icon-button" aria-label="Next week" onClick={() => onDay(addDays(data.week[0].date, 7))}><ChevronRight className="size-[1.125rem]" aria-hidden /></button>
      </div>
      <div className="grid grid-cols-6 gap-1 sm:gap-1.5" role="group" aria-label="Day">
        {data.week.map((d) => {
          const on = d.date === day
          return (
            <button key={d.date} aria-pressed={on} onClick={() => onDay(d.date)}
              className={`relative flex flex-col items-start rounded-[9px] border px-1.5 py-2 text-start transition-colors sm:px-2.5 ${on ? 'border-accent bg-accent-soft text-accent-text' : 'border-line bg-surface-2 hover:border-accent'}`}>
              <span className={`text-xs font-bold uppercase ${on ? '' : 'text-muted'}`}>{format(d.date, { weekday: 'short' })}</span>
              <span className="font-display text-base font-extrabold leading-snug">{format(d.date, { day: '2-digit' })}</span>
              <span className={`text-xs ${on ? '' : 'text-muted'}`}>{d.closed ? 'closed' : `${d.count} visits`}</span>
              {data.appointments.some((a) => a.mine && a.date === d.date) && <span className="absolute end-1.5 top-2 text-xs font-bold text-accent-text"><span aria-hidden className="block size-2 rounded-full bg-accent xl:hidden" /><span className="max-xl:sr-only">Yours</span></span>}
            </button>
          )
        })}
      </div>

      <div className="mb-2.5 mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1.5">
        <Heading title="Day agenda"><span data-testid="day-title">{format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></Heading>
        <ul className="flex flex-wrap gap-x-3 text-xs text-muted">
          {Object.values(CHANNEL).map((c) => <Legend key={c.label} dot={c.dot}>{c.label}</Legend>)}
          <Legend dot="bg-accent">Your booking</Legend>
        </ul>
      </div>
      {!info || info.closed ? (
        <p className="grid min-h-60 place-items-center rounded-[10px] border border-line bg-surface-2 px-6 text-center text-sm text-muted">Closed{info?.holiday ? ` for ${info.holiday}` : ''}</p>
      ) : (
        <Calendar data={data} day={day} highlight={highlight} open={open} />
      )}

      <div className="mt-4 grid items-start gap-3 sm:grid-cols-2">
        <section className="rounded-[10px] border border-line bg-surface-2 px-3 py-2.5" aria-labelledby="today-title">
          <h3 id="today-title" className="mb-1.5 text-sm font-bold">Today's visits</h3>
          {data.today_list.length ? (
            <ul>
              {data.today_list.map((a) => <TodayRow key={a.key} a={a} past={`${a.date}T${a.end}` < data.now} doctor={data.practitioners.find((p) => p.id === a.practitioner_id)!.name} />)}
            </ul>
          ) : <p className="text-[0.8125rem] text-muted">No visits today.</p>}
        </section>
        <section className="rounded-[10px] border border-line bg-surface-2 px-3 py-2.5" aria-labelledby="tasks-title">
          <h3 id="tasks-title" className="mb-1.5 flex items-center gap-2 text-sm font-bold"><Phone className="size-4 text-muted" aria-hidden /> To call back <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent-text">{data.tasks.length}</span></h3>
          {data.tasks.length ? (
            <ul>
              {data.tasks.map((t) => (
                <li key={t.id} className={`border-t border-line py-2 text-[0.8125rem] ${t.mine ? 'font-semibold text-accent-text' : ''}`}>
                  <p className="break-words leading-snug">{t.reason}</p>
                  <p className="text-xs text-muted">{t.phone ?? 'No number yet'} · {t.created_at.slice(11, 16)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-[0.8125rem] text-muted">Nobody is waiting for a call.</p>}
        </section>
      </div>
      <p className="flex flex-wrap justify-between gap-x-4 pt-3 text-xs text-muted"><span className="flex items-center gap-2">{live} {failed ? 'Connection lost, trying again' : 'Sync active'}</span><span>Last updated {data.now.slice(11, 16)} · demo data</span></p>
    </section>
  )
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return <div><h3 className="font-display text-[0.9375rem] font-extrabold tracking-tight">{title}</h3><p className="text-xs text-muted">{children}</p></div>
}

function Legend({ dot, children }: { dot: string; children: ReactNode }) {
  return <li className="flex items-center gap-1.5"><span aria-hidden className={`size-2 rounded-full ${dot}`} />{children}</li>
}

function Stat({ label, value, note, dot }: { label: string; value: number; note: string; dot?: string }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface-2 px-2.5 py-2 sm:px-3 sm:py-2.5">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="flex items-center gap-2 font-display text-2xl font-extrabold tabular-nums leading-snug tracking-tight">{value}{dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}</dd>
      <dd className="text-xs text-muted">{note}</dd>
    </div>
  )
}

function TodayRow({ a, past, doctor }: { a: Appointment; past: boolean; doctor: string }) {
  return (
    <li className={`flex gap-2.5 border-t border-line py-2 text-[0.8125rem] ${a.mine ? 'text-accent-text' : ''}`}>
      <span className={`w-10 shrink-0 font-mono ${past ? 'text-muted' : ''}`}>{a.start}</span>
      <span className="min-w-0">
        <span className={`block truncate font-semibold ${past ? 'text-muted' : ''}`}>{a.service}</span>
        <span className="block truncate text-xs text-muted">{a.patient} · {doctor}</span>
      </span>
    </li>
  )
}
