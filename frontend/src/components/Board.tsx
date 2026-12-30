import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarCheck, CalendarDays, CalendarX, PhoneCall, Split } from 'lucide-react'
import { fetchDashboard, type DashboardData } from '../api'
import { closedOn, nextOpening } from '../calendar'
import { CHANNEL_IDS, CHANNELS } from '../channels'
import { count, dayDate, minutes, shortDate, time, weekday, weekdayShort } from '../format'
import { ChannelMark } from './Marks'

interface Bar { label: ReactNode; value: number; count?: boolean; tone?: 'past' | 'now'; closed?: boolean }

/** Counts of this clinic, on their own scale. Decoration: the same numbers follow as text. */
function MiniBars({ bars, counted }: { bars: Bar[]; counted?: boolean }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  return (
    <div aria-hidden className="mini-bars" data-counted={counted || undefined}>
      {bars.map((b, i) => (
        <div key={i}>
          {b.count && !b.closed && <b>{b.value}</b>}
          <span className={`mini-bar ${b.closed ? 'off-hours' : ''}`} data-tone={b.tone} style={{ height: b.closed ? '35%' : `max(2px, ${(b.value / max) * 100}%)` }} />
          <small>{b.label}</small>
        </div>
      ))}
    </div>
  )
}

/** The days of the week the numbers are about. The agenda in `data` can show another week: then the same endpoint is asked for this one. */
function useKpiWeek(data: DashboardData | null) {
  const from = data?.kpis.week.from
  const version = data?.version
  const own = data?.week[0].date === from ? data?.week : undefined
  const missing = !!data && !own
  const [other, setOther] = useState<{ from?: string; week: DashboardData['week'] } | null>(null)
  useEffect(() => {
    if (!missing) return
    let live = true
    fetchDashboard({ day: from }).then((d) => live && setOther({ from, week: d.week }), () => live && setOther(null))
    return () => void (live = false)
  }, [missing, from, version])
  return own ?? (other?.from === from ? other?.week : undefined)
}

export function Board({ data }: { data: DashboardData | null }) {
  const k = data?.kpis
  const week = useKpiWeek(data)
  const closed = data && closedOn(data.today)
  const opening = data && closed && nextOpening(data.today)
  const now = data ? minutes(data.now.slice(11, 16)) : 0
  const remaining = data?.today_list.filter((v) => `${v.date}T${v.start}` > data.now).length ?? 0
  const coming = !!data && !!k && k.week.from > data.today
  const n = (value: number | undefined) => value ?? <><span aria-hidden>–</span><span className="sr-only">Loading</span></>
  const hours = Array.from({ length: 9 }, (_, i) => ({ hour: 9 + i, visits: data?.today_list.filter((v) => minutes(v.start) >= (9 + i) * 60 && minutes(v.start) < (10 + i) * 60).length ?? 0 }))
  const split = `${coming ? 'Coming' : 'This'} week by booking channel`
  const calls = data?.tasks ?? []
  return (
    <section aria-label="Visits and call-backs" data-testid="board" className="board">
      <div className="board-visits">
        <div className="panel kpi" data-testid="kpi-today">
          <CalendarCheck className="kpi-icon" strokeWidth={1.75} aria-hidden />
          {closed && opening ? (
            <div className="kpi-value"><p className="type-time text-4xl">Closed</p><p className="leading-snug">{closed.reason}<span className="block text-text-muted">Opens {dayDate(opening.date)}, {opening.time}</span></p></div>
          ) : (
            <>
              <div className="kpi-value">
                <p className="type-time text-5xl">{n(k?.visits_today)}</p>
                <p>{k?.visits_today === 1 ? 'visit scheduled today' : 'visits scheduled today'}<span className="block">{data ? (remaining || !k?.visits_today ? k?.visits_today ? `${remaining} still to come` : '\u00a0' : 'The day is over') : '\u00a0'}</span></p>
              </div>
              <MiniBars bars={hours.map((h, i) => ({ value: h.visits, label: i % 2 ? '' : String(h.hour).padStart(2, '0'), tone: h.hour * 60 <= now ? 'past' : undefined }))} />
              {!!k?.visits_today && <p className="sr-only">By starting hour: {hours.filter((h) => h.visits).map((h) => `${time(h.hour * 60)}, ${count(h.visits, 'visit')}`).join('; ')}</p>}
            </>
          )}
        </div>
        <div className="panel kpi" data-testid="kpi-week">
          <CalendarDays className="kpi-icon" strokeWidth={1.75} aria-hidden />
          <div className="kpi-value">
            <p className="type-time text-5xl">{n(k?.week.total)}</p>
            <p>{k?.week.total === 1 ? 'visit' : 'visits'} {coming ? 'in the coming week' : 'this week'},<span className="block">{k ? `${shortDate(k.week.from)} to ${shortDate(k.week.to)}` : '\u00a0'}</span></p>
          </div>
          {(week || !data) && <MiniBars counted bars={(week ?? Array.from({ length: 6 }, () => null)).map((d) => ({ value: d?.count ?? 0, count: !!d, closed: !!d?.closed, tone: d && d.date === data?.today ? 'now' : undefined, label: d ? <><span className="md:hidden">{weekdayShort(d.date)[0]}</span><span className="max-md:hidden">{weekdayShort(d.date)}</span></> : '\u00a0' }))} />}
          {week && <ul aria-label="Visits by day" className="sr-only">{week.map((d) => <li key={d.date}>{weekday(d.date)}, {d.closed ? 'closed' : d.count ? count(d.count, 'visit') : 'no visits'}{d.date === data?.today && ', today'}</li>)}</ul>}
        </div>
      </div>
      <div className="board-more">
        <div className="panel kpi">
          <h2 className="kpi-title"><Split strokeWidth={1.75} aria-hidden /> {split}</h2>
          <div aria-hidden className="split-bar">{CHANNEL_IDS.map((id) => (k ? k.week[id] > 0 && <i key={id} data-channel={id} style={{ flexGrow: k.week[id] }} /> : null))}</div>
          <ul aria-label={split} className="split-list">
            {CHANNEL_IDS.map((id) => <li key={id} data-testid={`kpi-${id}`}><ChannelMark channel={id} /> <b>{k?.week[id] ?? '–'}</b></li>)}
          </ul>
        </div>
        <div className="panel kpi kpi-follow">
          <Link to="/clinic/callbacks" className="row-link">
            <PhoneCall strokeWidth={1.75} aria-hidden />
            <span className="type-time text-3xl">{n(k?.callbacks_open)}</span> <span className="text-link underline underline-offset-3">{k?.callbacks_open === 1 ? 'call-back' : 'call-backs'} not done</span>
            {calls.length > 0 && <span aria-hidden className="kpi-calls">{calls.slice(0, 5).map((t) => { const { Icon } = CHANNELS[t.channel]; return <span key={t.id} data-channel={t.channel} className="chip-icon"><Icon className="size-4" strokeWidth={1.75} /></span> })}{k!.callbacks_open > Math.min(5, calls.length) && <b>+{k!.callbacks_open - Math.min(5, calls.length)}</b>}</span>}
          </Link>
          <p><CalendarX strokeWidth={1.75} aria-hidden /><span className="type-time text-3xl">{n(k?.cancelled_7d)}</span> <span className="text-text-muted">{k?.cancelled_7d === 1 ? 'cancellation' : 'cancellations'} in the last 7 days</span></p>
        </div>
      </div>
    </section>
  )
}
