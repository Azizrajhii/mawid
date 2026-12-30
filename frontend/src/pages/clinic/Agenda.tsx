import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { announce } from '../../announce'
import { closedOn, closedText, emptyWeek, nextOpening } from '../../calendar'
import { CHANNEL_IDS } from '../../channels'
import { refresh, useClinic } from '../../clinicStore'
import { DayGrid } from '../../components/DayGrid'
import { ChannelMark } from '../../components/Marks'
import { VisitSheet } from '../../components/VisitSheet'
import { WeekGrid } from '../../components/WeekGrid'
import { addDays, count, dayNumber, fullDate, isDate, longDate, monday, shortDate, shortName, weekdayShort } from '../../format'
import { scrollBehavior, swapIn } from '../../motion'
import { useSheet } from '../../useSheet'
import { LoadFailed, PageHead } from './Shell'

const WEEKS_BACK = 4
const DAYS_AHEAD = 90

export function Agenda() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'week' ? 'week' : 'day'
  const booking = params.get('booking') ?? undefined
  const dayParam = params.get('day')
  const sheet = useSheet('visit')
  const asked = isDate(dayParam) ? dayParam : undefined
  const { data: real, loaded, failed, arrived } = useClinic({ day: asked, booking })
  // Until the server answers, the same page with an empty grid.
  const empty = useMemo(() => emptyWeek(asked), [asked])
  const data = real ?? empty
  const { today } = data
  const day = asked ?? data.day

  const known = !!real && real.week.some((d) => d.date === monday(day))
  const answered = known && loaded.booking === booking
  const visits = known ? data.appointments.filter((v) => v.date === day) : []
  const visit = sheet.value ? data.appointments.find((v) => v.ref === sheet.value) ?? data.latest.find((v) => v.ref === sheet.value) : undefined
  const target = visit?.ref ?? (booking && answered && data.highlight?.status === 'booked' && data.highlight.date === day ? data.highlight.ref : undefined)
  const targetDoctor = data.appointments.find((v) => v.ref === target)?.practitioner_id
  const working = known ? data.practitioners.find((p) => p.windows[day]?.length)?.id : undefined
  const chosen = data.practitioners.find((p) => p.id === params.get('with'))?.id ?? targetDoctor ?? working ?? 'amel'

  /** Moving around replaces the address: Back leaves the agenda. */
  const go = (change: Record<string, string | null>) => setParams((p) => {
    for (const [key, value] of Object.entries(change)) if (value === null) p.delete(key); else p.set(key, value)
    return p
  }, { replace: true, preventScrollReset: true })
  const goDay = (to: string | null) => go({ day: to, visit: null, booking: null, with: null })

  // The grid slides a little in the direction of travel. Never on the first view or on a live update.
  const plot = useRef<HTMLDivElement>(null)
  const shown = useRef({ day: real ? day : undefined, view })
  useLayoutEffect(() => {
    const before = shown.current
    if (!real) return
    shown.current = { day, view }
    if (before.day && (before.day !== day || before.view !== view)) swapIn(plot.current, day < before.day ? -1 : 1)
  }, [day, view, real])

  const closed = closedOn(day)
  const said = useRef(real ? day : undefined)
  const sentence = known ? `${longDate(day)}, ${closed ? 'closed' : count(visits.length, 'visit')}` : ''
  useEffect(() => {
    if (!sentence || said.current === day) return
    if (said.current) announce(sentence)
    said.current = day
  }, [sentence, day])

  // A link to one visit brings it into view, once. A visit opened by a tap already is.
  const scrolled = useRef<string>(undefined)
  useEffect(() => {
    if (!target || view !== 'day' || scrolled.current === target) return
    const block = plot.current?.querySelector(`[data-ref="${target}"]`)
    if (!block) return
    scrolled.current = target
    block.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
  }, [target, view, known])

  if (failed && !real) return <><PageHead title="Agenda" /><LoadFailed title="The agenda could not be loaded" onRetry={() => void refresh()} /></>

  const start = monday(day)
  const days = Array.from({ length: 6 }, (_, i) => addDays(start, i))
  const first = addDays(monday(today), -7 * WEEKS_BACK)
  const last = addDays(today, DAYS_AHEAD)
  const clamp = (d: string) => (d < first ? first : d > last ? last : d)
  const gone = sheet.value && known && !visit
  const opening = closed && nextOpening(day)
  return (
    <>
      <PageHead title="Agenda">
        <div role="group" aria-label="View" className="segmented max-lg:mt-2 lg:me-auto">
          {(['day', 'week'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => go({ view: v === 'week' ? v : null, visit: null })}>{v === 'day' ? 'Day' : 'Week'}</button>)}
        </div>
      </PageHead>

      {!real && <p className="sr-only">Loading</p>}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
        <button type="button" className="btn-icon -ms-2" aria-label="Previous week" disabled={start <= first} onClick={() => goDay(clamp(addDays(day, -7)))}><ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden /></button>
        <p className="min-w-32 text-center font-semibold">{shortDate(days[0])} to {shortDate(days[5])}</p>
        <button type="button" className="btn-icon" aria-label="Next week" disabled={addDays(start, 7) > last} onClick={() => goDay(clamp(addDays(day, 7)))}><ChevronRight className="size-5" strokeWidth={1.75} aria-hidden /></button>
        <button type="button" className="btn btn-secondary btn-sm ms-auto lg:ms-2" onClick={() => goDay(null)}>Today</button>
        <Legend className="max-lg:hidden lg:ms-auto" />
      </div>

      {view === 'day' && (
        <div role="group" aria-label="Day" className="mt-3 grid grid-cols-6 gap-1.5 md:gap-2">
          {days.map((d) => {
            const off = closedOn(d)
            const n = known ? data.week.find((w) => w.date === d)?.count ?? 0 : null
            const own = data.appointments.some((v) => v.mine && v.date === d)
            return (
              <button key={d} type="button" className={`day-chip h-15 ${off ? 'off-hours' : ''}`} aria-pressed={d === day} aria-current={d === today ? 'date' : undefined} disabled={d < first || d > last}
                aria-label={`${longDate(d)}, ${off ? 'Closed' : n === null ? '' : count(n, 'visit')}${own ? ', Yours' : ''}`} onClick={() => goDay(d)}>
                <span className="md:hidden">{weekdayShort(d)}</span><span className="type-time text-lg md:hidden">{dayNumber(d)}</span>
                <span className="flex items-baseline gap-1.5 max-md:hidden">{weekdayShort(d)}<span className="type-time text-xl">{dayNumber(d)}</span></span>
                <span>{off ? 'Closed' : n === null ? ' ' : <>{n}<span className="max-md:hidden"> {n === 1 ? 'visit' : 'visits'}</span></>}</span>
                {own && <span className="own-dot absolute end-1.5 top-1.5" />}
              </button>
            )
          })}
        </div>
      )}

      {gone && <p className="mt-4 font-semibold">This visit is no longer on this day.</p>}
      <div ref={plot} className="mt-5">
        <h2 data-testid="day-title" className={view === 'week' ? 'sr-only' : 'mb-3 text-xl font-semibold leading-tight'}>{fullDate(day)}</h2>
        {view === 'week' ? <WeekGrid data={data} days={days} known={known} /> : closed && opening ? (
          <div className="off-hours grid h-60 content-center justify-items-center gap-4 rounded-(--radius-block) px-4 text-center">
            <p className="text-2xl font-semibold">{closedText(closed)}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => goDay(opening.date)}>Go to {longDate(opening.date)}</button>
          </div>
        ) : (
          <>
            <div role="group" aria-label="Practitioner" className="sticky top-(--size-banner) z-20 -mx-4 bg-bg px-4 pb-2 md:hidden">
              <div className="segmented w-full [&>button]:min-h-12 [&>button]:px-1">
                {data.practitioners.map((p) => {
                  const off = known && !p.windows[day]?.length
                  const n = visits.filter((v) => v.practitioner_id === p.id).length
                  return <button key={p.id} type="button" aria-pressed={p.id === chosen} aria-label={`${shortName(p.name)}, ${off ? 'Off' : known ? count(n, 'visit') : ''}`} onClick={() => go({ with: p.id, visit: null })}>{shortName(p.name)} <span className="font-normal">{off ? 'Off' : known && n}</span></button>
                })}
              </div>
            </div>
            {known && !visits.length && <p className="mb-3">No visits this day.</p>}
            <DayGrid day={day} practitioners={data.practitioners} visits={visits} known={known} now={data.now} chosen={chosen} arrived={arrived} highlight={target} onOpen={(v) => { scrolled.current = v.ref; sheet.open(v.ref) }} />
          </>
        )}
      </div>
      <Legend className="mt-5 lg:hidden" />
      <VisitSheet visit={visit} practitioners={data.practitioners} onClose={sheet.close} />
    </>
  )
}

function Legend({ className }: { className: string }) {
  return (
    <ul aria-label="Booking channel" className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${className}`}>
      {CHANNEL_IDS.map((id) => <li key={id} className="inline-flex"><ChannelMark channel={id} /></li>)}
      <li className="type-dense inline-flex items-center gap-1.5"><span aria-hidden className="own size-4 rounded-[4px]" />Your booking</li>
    </ul>
  )
}
