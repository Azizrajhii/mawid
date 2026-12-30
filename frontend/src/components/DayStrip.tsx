import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { CalendarDays, type LucideIcon } from 'lucide-react'
import type { DashboardData, Visit } from '../api'
import { closedOn, closedText } from '../calendar'
import { prefetch } from '../chunks'
import { count, dayDate, longDate, minutes, shortName } from '../format'
import { hasPlayed, markPlayed } from '../motion'
import { at, LaneAxis, LaneBase, position } from './Lane'
import { AppTitle, Legend, VisitLabel } from './Marks'

interface Props {
  data: DashboardData | null
  day: string | undefined
  arrived: ReadonlyMap<string, 'new' | 'changed'>
  /** On phones, show only this practitioner's lane, without the heading (the booked step of /demo). */
  only?: string
  note?: string
  highlight?: string
  Icon?: LucideIcon
  /** Where there is room for the channel names. */
  legend?: string
  className?: string
}

/** One day of the clinic, drawn to scale: a lane per practitioner, 09:00 to 18:00. */
export function DayStrip({ data, day, arrived, only, note, highlight, Icon = CalendarDays, legend = 'max-xl:hidden', className = '' }: Props) {
  const known = !!data && !!day && data.week.some((d) => d.date === day)
  const closed = day ? closedOn(day) : null
  const hide = (id?: string) => (only && only !== id ? 'max-lg:hidden' : '')
  return (
    <section aria-label="Day agenda" className={`strip min-w-0 ${className}`}>
      <div className={`strip-head ${hide()}`}>
        <div className="me-auto flex flex-wrap items-baseline gap-x-3 max-md:min-h-11 max-md:flex-col max-md:justify-center"><AppTitle Icon={Icon}><span data-testid="day-title">{day ? <><span className="md:hidden">{dayDate(day)}</span><span className="max-md:hidden">{longDate(day)}</span></> : ' '}</span></AppTitle>
        {note && <span className="text-xs text-text-muted">{note}</span>}</div>
        <Legend className={`strip-legend ${legend}`} />
        {day && <Link to={`/clinic/agenda?day=${day}`} {...prefetch('clinic')} className="link link-row shrink-0">Open the agenda</Link>}
      </div>
      {closed ? (
        <p className="strip-closed off-hours">{closedText(closed)}</p>
      ) : (
        <>
          <LaneAxis className="ms-(--name)" />
          {(data?.practitioners ?? [1, 2, 3]).map((p) => {
            if (typeof p === 'number') return <div key={p} className="strip-row"><div className="lane" /></div>
            const visits = known ? data!.appointments.filter((a) => a.date === day && a.practitioner_id === p.id) : []
            return (
              <div key={p.id} className={`strip-row ${hide(p.id)}`}>
                <span className="strip-name type-dense text-2xs font-semibold"><span className="md:hidden">{p.name.split(' ')[1]}</span><span className="max-md:hidden">{shortName(p.name)}</span></span>
                <ul aria-label={`${p.name}, ${count(visits.length, 'visit')}`} className="lane" data-own={visits.some((v) => v.mine) || undefined}>
                  {known && <LaneBase windows={p.windows[day!] ?? []} />}
                  {visits.map((v) => <Block key={v.ref} visit={v} arrived={arrived.get(v.ref)} highlight={highlight === v.ref} />)}
                </ul>
              </div>
            )
          })}
        </>
      )}
    </section>
  )
}

function Block({ visit: v, arrived, highlight }: { visit: Visit; arrived?: 'new' | 'changed'; highlight: boolean }) {
  // The visitor's booking lands once on each side: in the demo when it is made, in the clinic the first time they see it there.
  const surface = `${highlight ? 'clinic' : 'day'}:${v.ref}:${v.date}${v.start}`
  const first = useRef(v.mine && !hasPlayed(surface))
  useEffect(() => { if (v.mine) markPlayed(surface) }, [v.mine, surface])
  if (!v.mine) {
    return <li data-channel={v.channel} data-arrived={arrived} className="visit" style={at(v.start, v.end)}><span className="sr-only">{v.start}, {v.service}</span><VisitLabel start={v.start} service={v.service} name={v.patient} channel={v.channel} /></li>
  }
  // After 14:00 the name goes to the left of the block, or it would leave the lane.
  const flip = minutes(v.start) >= 840
  const left = position(minutes(v.start))
  const width = `max(${position(minutes(v.end)) - left}cqw - 2px, var(--own-min))`
  const place: CSSProperties = flip ? { right: `calc(${100 - left}% - 1px - ${width})` } : { left: `calc(${left}% + 1px)` }
  return (
    <li data-testid="my-visit" className={`own-visit ${flip ? 'items-end' : 'items-start'}`} style={place}>
      <span data-mine="" data-arrived={arrived ?? (first.current ? 'new' : undefined)} data-highlight={highlight || undefined} className="visit" style={{ width: `calc(${width})` }}><VisitLabel start={v.start} service={v.service} /></span>
      <span className="type-dense block max-w-48 truncate rounded-sm bg-surface px-0.5 text-xs font-semibold leading-4 text-own-ink"><span className="tabular-nums">{v.start}</span> {v.patient}<span className="sr-only">, {v.service}, your booking</span></span>
    </li>
  )
}
