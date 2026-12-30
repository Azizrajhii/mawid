import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { DashboardData, Visit } from '../../api'
import { announce } from '../../announce'
import { closedOn, nextOpening } from '../../calendar'
import { CHANNEL_IDS, CHANNELS } from '../../channels'
import { refresh, useClinic } from '../../clinicStore'
import { DayStrip } from '../../components/DayStrip'
import { ChannelMark, StatusTag, YoursTag } from '../../components/Marks'
import { clock, count, dayDate, longDate, shortDate, shortName, weekdayShort } from '../../format'
import { LoadFailed, PageHead } from './Shell'

export function Dashboard() {
  const [params] = useSearchParams()
  const booking = params.get('booking') ?? undefined
  const { data, loaded, failed, arrived } = useClinic({ booking })
  const asked = booking !== undefined
  const ready = !!data && loaded.booking === booking
  const highlight = ready ? data.highlight : null

  // Said once, when the answer to this link is known.
  const told = useRef<string>(undefined)
  useEffect(() => {
    if (!asked || !ready || told.current === booking) return
    told.current = booking
    announce(!highlight ? "This booking can't be shown here." : highlight.status === 'cancelled' ? 'This booking is cancelled.' : `Your booking ${highlight.moves.length ? 'was moved to' : 'is on'} ${longDate(highlight.date)}.`)
  }, [asked, ready, booking, highlight])

  const day = highlight?.date ?? data?.day
  const next = data && !highlight && day !== data.today
  return (
    <>
      <PageHead title="Dashboard">{data && <p className="text-text-muted max-lg:hidden">{longDate(data.now)}, {clock(data.now)}</p>}</PageHead>
      {failed && !data ? <LoadFailed title="The dashboard could not be loaded" onRetry={() => void refresh()} /> : (
        <div className="grid grid-cols-1 gap-5 lg:gap-7">
          {asked && <YourBooking ready={ready} visit={highlight} practitioners={data?.practitioners} />}
          <Board data={data} />
          <DayStrip data={data} day={day} arrived={arrived} note={next ? 'Next open day' : undefined} highlight={highlight?.ref} />
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-10">
            <Latest data={data} arrived={arrived} highlight={highlight?.ref} />
            <div className="grid content-start gap-8 md:max-xl:grid-cols-2">
              <Today data={data} />
              {data && <ToCall data={data} />}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

const who = (data: Pick<DashboardData, 'practitioners'>, id: string) => data.practitioners.find((p) => p.id === id)?.name ?? ''

/** The visitor's own booking, asked for by the link from /demo. Same height in every state. */
function YourBooking({ ready, visit, practitioners }: { ready: boolean; visit: Visit | null; practitioners?: DashboardData['practitioners'] }) {
  if (!ready) return <div data-testid="your-booking" data-state="loading" className="your-booking bg-raised"><p>Finding your booking</p></div>
  if (!visit) {
    return (
      <div data-testid="your-booking" data-state="missing" className="your-booking bg-surface outline-1 -outline-offset-1 outline-dashed outline-border-strong">
        <div className="min-w-0 flex-1 leading-snug"><h2 className="font-semibold">This booking can't be shown here</h2><p className="text-text-muted">It was made in another browser, or the nightly reset cleared it.</p></div>
        <Link to="/demo" className="btn btn-secondary btn-sm shrink-0">Make a booking</Link>
      </div>
    )
  }
  const cancelled = visit.status === 'cancelled'
  const old = visit.moves.at(-1)?.from
  return (
    <div data-testid="your-booking" data-state={cancelled ? 'cancelled' : visit.moves.length ? 'moved' : 'booked'} className={`your-booking ${cancelled ? 'bg-surface text-text-muted outline-1 -outline-offset-1 outline-dashed outline-border-strong' : 'own'}`}>
      <p className="order-1">
        {cancelled ? <s className="type-time text-4xl">{visit.start}</s> : <span className="type-time text-4xl">{visit.start}</span>}
      </p>
      <div className="min-w-0 leading-snug max-md:contents md:order-2 md:flex-1">
        <div className="flex items-baseline gap-3 max-md:w-full">
          <h2 className="font-semibold">{cancelled ? 'You cancelled this booking' : visit.moves.length ? 'Your booking was moved' : 'Your booking'}</h2>
          {!cancelled && old && <p className="type-axis text-xl"><span className="sr-only">Old time </span><s>{clock(old)}</s></p>}
        </div>
        <p className="truncate max-md:type-dense max-md:order-3 max-md:w-full">{dayDate(visit.date)}, {visit.service}, {shortName(practitioners?.find((p) => p.id === visit.practitioner_id)?.name ?? '')}</p>
      </div>
      {!cancelled && <Link to={`/clinic/agenda?day=${visit.date}&booking=${visit.id}`} className="own-button order-2 ms-auto md:order-3">Open it in the agenda</Link>}
    </div>
  )
}

function Board({ data }: { data: DashboardData | null }) {
  const k = data?.kpis
  const closed = data && closedOn(data.today)
  const opening = data && closed && nextOpening(data.today)
  const remaining = data?.today_list.filter((v) => `${v.date}T${v.start}` > data.now).length ?? 0
  const coming = !!data && !!k && k.week.from > data.today
  const n = (value: number | undefined) => value ?? <><span aria-hidden>–</span><span className="sr-only">Loading</span></>
  return (
    <section aria-label="Visits and call-backs" data-testid="board" className="board">
      <div className="board-today">
        {closed && opening ? (
          <><p className="type-time text-5xl">Closed</p><p className="leading-snug">{closed.reason}<span className="block text-text-muted">Opens {dayDate(opening.date)}, {opening.time}</span></p></>
        ) : (
          <>
            <p className="type-time text-figure leading-[0.85]">{n(k?.visits_today)}</p>
            <p className="leading-snug">{k?.visits_today === 1 ? 'visit scheduled today' : 'visits scheduled today'}<span className="block text-text-muted">{data ? remaining || !k?.visits_today ? `${remaining} still to come` : 'The day is over' : ' '}</span></p>
          </>
        )}
      </div>
      <div className="board-week">
        <p className="flex flex-wrap items-baseline gap-x-2"><span className="type-time text-3xl">{n(k?.week.total)}</span> <span>{k?.week.total === 1 ? 'visit' : 'visits'} {coming ? 'in the coming week' : 'this week'}{k && <span className="text-text-muted">, {shortDate(k.week.from)} to {shortDate(k.week.to)}</span>}</span></p>
        <ul aria-label="By booking channel" className="channel-bar">
          {CHANNEL_IDS.map((id) => <li key={id} data-channel={id} className="visit type-dense" style={{ flexGrow: k?.week[id] ?? 1 }}>{CHANNELS[id].label} <b>{k?.week[id] ?? '–'}</b></li>)}
        </ul>
      </div>
      <p className="board-cell"><span className="type-time text-3xl">{n(k?.cancelled_7d)}</span> <span className="leading-snug text-text-muted">{k?.cancelled_7d === 1 ? 'cancellation' : 'cancellations'} in the last 7 days</span></p>
      <Link to="/clinic/callbacks" className="board-cell hover:bg-raised"><span className="type-time text-3xl">{n(k?.callbacks_open)}</span> <span className="leading-snug text-link underline underline-offset-3">{k?.callbacks_open === 1 ? 'call-back' : 'call-backs'} not done</span></Link>
    </section>
  )
}

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2 className="text-lg font-semibold">{title}</h2>{children}</div>
}

function Latest({ data, arrived, highlight }: { data: DashboardData | null; arrived: ReadonlyMap<string, 'new' | 'changed'>; highlight?: string }) {
  const today = data?.kpis.booked_today
  const total = today ? today.web + today.whatsapp + today.desk : 0
  const split = today && [[today.web, 'web chat'], [today.whatsapp, 'WhatsApp'], [today.desk, 'front desk']].filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(', ')
  return (
    <section className="min-w-0">
      <Heading title="Latest bookings">{data && <p className="text-xs text-text-muted">{total ? `${total} booked since midnight: ${split}` : 'No new booking since midnight'}</p>}</Heading>
      {data && !data.latest.length ? <p>No bookings yet. <Link to="/demo" className="link">Make a booking</Link></p> : (
        <table className="table">
          <colgroup><col className="w-16 md:w-24" /><col /><col className="w-44 max-md:hidden" /><col className="w-10 md:w-32" /></colgroup>
          <thead><tr><th scope="col">Booked</th><th scope="col">Treatment and practitioner</th><th scope="col" className="max-md:hidden">Visit</th><th scope="col"><span className="max-md:sr-only">Channel</span></th></tr></thead>
          <tbody>
            {data ? data.latest.map((v) => {
              const doctor = who(data, v.practitioner_id)
              const to = v.status === 'cancelled' ? `/clinic/patients?patient=${v.patient_ref}` : `/clinic/agenda?day=${v.date}&visit=${v.ref}`
              return (
                <tr key={v.ref} data-testid="feed-row" data-arrived={arrived.get(v.ref)} data-new={v.ref === highlight || undefined} className="feed-row row-link">
                  <td><span className="type-time text-xl">{v.booked_at.startsWith(data.today) ? clock(v.booked_at) : weekdayShort(v.booked_at)}</span></td>
                  <td className="leading-snug">
                    <Link to={to} aria-label={`${v.service}, ${doctor}, ${longDate(v.date)} at ${v.start}, ${CHANNELS[v.channel].label}`} className={`row-target font-semibold ${v.status === 'cancelled' ? 'text-text-muted line-through' : ''}`}>{v.service}</Link>
                    <span className="flex flex-wrap items-center gap-x-2 text-text-muted">{shortName(doctor)}<span className="md:hidden">{dayDate(v.date)} {v.start}</span><StatusTag visit={v} fresh={v.ref === highlight} />{v.mine && <YoursTag />}</span>
                  </td>
                  <td className="max-md:hidden">{dayDate(v.date)}, <b>{v.start}</b></td>
                  <td><ChannelMark channel={v.channel} short /></td>
                </tr>
              )
            }) : Array.from({ length: 8 }, (_, i) => <tr key={i}><td className="h-14" /><td /><td className="max-md:hidden" /><td /></tr>)}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-2xs text-text-muted">WhatsApp rows are sample data. WhatsApp is built and tested, not connected on this public demo.</p>
    </section>
  )
}

function Today({ data }: { data: DashboardData | null }) {
  const closed = data && closedOn(data.today)
  const next = data?.today_list.filter((v) => `${v.date}T${v.end}` > data.now) ?? []
  const past = (data?.today_list.length ?? 0) - next.length
  let empty = ''
  if (data && closed) {
    const opening = nextOpening(data.today)
    empty = `Closed today. The clinic opens ${longDate(opening.date)} at ${opening.time}.`
  } else if (data && !next.length) empty = past ? 'The day is over.' : 'No visits today.'
  return (
    <section className="min-w-0">
      <Heading title="Today" />
      {empty ? <p>{empty}</p> : (
        <ul className="border-t border-border">
          {data && next.slice(0, 6).map((v) => (
            <li key={v.ref} className="row-link relative flex min-h-12 items-center gap-4 border-b border-border py-1.5 leading-snug">
              <span className="type-time w-12 shrink-0 text-xl">{v.start}</span>
              <span className="min-w-0 flex-1"><Link to={`/clinic/agenda?day=${v.date}&visit=${v.ref}`} className="row-target block truncate font-semibold">{v.service}</Link><span className="block truncate text-text-muted">{v.patient}, {shortName(who(data, v.practitioner_id))}</span></span>
              {v.mine && <YoursTag />}
            </li>
          ))}
        </ul>
      )}
      {past > 0 && <p className="mt-2 text-text-muted">Earlier today: {count(past, 'visit')}</p>}
      {data && data.today_list.length > 0 && <Link to={`/clinic/agenda?day=${data.today}`} className="link link-row">All in the agenda</Link>}
    </section>
  )
}

function ToCall({ data }: { data: DashboardData | null }) {
  return (
    <section className="min-w-0">
      <Heading title="To call back" />
      {data && !data.tasks.length ? <p>Nobody is waiting for a call.</p> : (
        <ul className="border-t border-border">
          {data?.tasks.slice(0, 3).map((t) => (
            <li key={t.id} className="flex gap-4 border-b border-border py-2.5 leading-snug">
              <span className="type-time w-12 shrink-0 text-xl">{t.created_at.startsWith(data.today) ? clock(t.created_at) : weekdayShort(t.created_at)}</span>
              <span className="min-w-0"><span dir="auto" className="line-clamp-2 break-words">{t.reason}</span><span className="text-text-muted">{t.phone ?? 'No number yet'}</span></span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/clinic/callbacks" className="link link-row">All call-backs</Link>
    </section>
  )
}
