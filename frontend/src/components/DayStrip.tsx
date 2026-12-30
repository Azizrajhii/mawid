import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { DashboardData, Visit } from '../api'
import { closedOn, closedText } from '../calendar'
import { prefetch } from '../chunks'
import { count, longDate, minutes } from '../format'
import { hasPlayed, markPlayed } from '../motion'
import { at, LaneAxis, LaneBase, position } from './Lane'

interface Props {
  data: DashboardData | null
  day: string | undefined
  arrived: ReadonlyMap<string, 'new' | 'changed'>
  /** On phones, show only this practitioner's lane, without the heading (the booked step of /demo). */
  only?: string
  note?: string
  highlight?: string
  className?: string
}

/** One day of the clinic, drawn to scale: a lane per practitioner, 09:00 to 18:00. */
export function DayStrip({ data, day, arrived, only, note, highlight, className = '' }: Props) {
  const known = !!data && !!day && data.week.some((d) => d.date === day)
  const closed = day ? closedOn(day) : null
  return (
    <section aria-label="Day agenda" className={`strip min-w-0 ${className}`}>
      <div className={`flex min-h-11 items-baseline justify-between gap-x-4 ${only ? 'max-lg:hidden' : ''}`}>
        <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg font-semibold"><span data-testid="day-title">{day ? longDate(day) : ' '}</span>{note && <span className="text-xs font-normal text-text-muted max-md:w-full">{note}</span>}</h2>
        {day && <Link to={`/clinic/agenda?day=${day}`} {...prefetch('clinic')} className="link link-row shrink-0">Open the agenda</Link>}
      </div>
      {closed ? (
        <p className="off-hours grid h-44 place-items-center rounded-(--radius-block) px-4 text-center text-lg font-semibold">{closedText(closed)}</p>
      ) : (
        <>
          <LaneAxis className="ms-11 lg:ms-22" />
          {(data?.practitioners ?? [1, 2, 3]).map((p) => {
            if (typeof p === 'number') return <div key={p} className="strip-row box-content h-10 border-t border-border lg:h-(--lane)" />
            const visits = known ? data!.appointments.filter((a) => a.date === day && a.practitioner_id === p.id) : []
            return (
              <div key={p.id} className={`strip-row flex border-t border-border ${only && only !== p.id ? 'max-lg:hidden' : ''}`}>
                <span className="type-dense flex h-10 w-11 shrink-0 items-center text-2xs font-semibold lg:h-11 lg:w-22 lg:text-xs"><span className="lg:hidden">{p.name.split(' ')[1]}</span><span className="max-lg:hidden">{p.name.split(' ').slice(0, 2).join(' ')}</span></span>
                <ul aria-label={`${p.name}, ${count(visits.length, 'visit')}`} className={`lane min-w-0 flex-1 lg:h-(--lane) ${visits.some((v) => v.mine) ? 'h-14' : 'h-10'}`}>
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
  // The visitor's booking lands once on the clinic's side, the first time they see it there.
  const surface = `clinic:${v.ref}:${v.date}${v.start}`
  const first = useRef(highlight && !hasPlayed(surface))
  useEffect(() => { if (highlight) markPlayed(surface) }, [highlight, surface])
  const label = `${v.start}, ${v.service}`
  if (!v.mine) {
    return <li data-channel={v.channel} data-arrived={arrived} className="visit absolute top-1.5 h-7 lg:h-(--bar)" style={at(v.start, v.end)}><span className="sr-only">{label}</span><span aria-hidden className="visit-label type-dense"><b>{v.start}</b><span>{v.patient}</span></span></li>
  }
  // After 14:00 the name goes to the left of the block, or it would leave the lane.
  const flip = minutes(v.start) >= 840
  const width = position(minutes(v.end)) - position(minutes(v.start))
  const place: CSSProperties = flip ? { right: `${100 - position(minutes(v.end))}%` } : { left: `${position(minutes(v.start))}%` }
  return (
    <li data-testid="my-visit" className={`absolute top-1.5 z-10 flex flex-col ${flip ? 'items-end' : 'items-start'}`} style={place}>
      <span data-mine="" data-arrived={arrived ?? (first.current ? 'new' : undefined)} data-highlight={highlight || undefined} className="visit h-7 lg:h-(--bar)" style={{ width: `${width}cqw` }} />
      <span className="type-dense block max-w-48 truncate rounded-sm bg-surface px-0.5 text-xs font-semibold leading-4 text-own-ink"><span className="tabular-nums">{v.start}</span> {v.patient}<span className="sr-only">, {v.service}, your booking</span></span>
    </li>
  )
}
