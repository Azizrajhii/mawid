import type { CSSProperties } from 'react'
import type { Practitioner, Visit } from '../api'
import { hoursOn } from '../calendar'
import { CHANNELS } from '../channels'
import { clock, count, minutes, time, weekday } from '../format'

const range = (start: number, end: number) => ({ '--s': start, '--e': end }) as CSSProperties

interface Props {
  day: string
  practitioners: Practitioner[]
  visits: Visit[]
  /** False while another week loads: the frame, without working hours or visits. */
  known: boolean
  now: string
  chosen: string
  arrived: ReadonlyMap<string, 'new' | 'changed'>
  highlight?: string
  onOpen: (visit: Visit) => void
}

/** One day, a column per practitioner, 56 pixels per half hour. On phones one column, chosen above. */
export function DayGrid({ day, practitioners, visits, known, now, chosen, arrived, highlight, onOpen }: Props) {
  const [open, close] = hoursOn(day)!.map(minutes)
  const hours = Array.from({ length: (close - open) / 60 }, (_, i) => open + i * 60)
  const current = now.startsWith(day) ? minutes(clock(now)) : 0
  return (
    <div className="day-grid" style={{ '--from': open, '--to': close } as CSSProperties}>
      <div className="day-grid-head max-md:hidden">
        <span />
        {practitioners.map((p) => <div key={p.id}><p className="truncate font-semibold">{p.name}</p><p className="truncate text-2xs text-text-muted">{p.role}{known && `, ${visits.filter((v) => v.practitioner_id === p.id).length}`}</p></div>)}
      </div>
      <div className="day-grid-body">
        {hours.map((h) => <div key={h} aria-hidden className="grid-hour" style={range(h, h + 60)}><span className="type-axis">{time(h)}</span></div>)}
        {practitioners.map((p) => {
          const own = visits.filter((v) => v.practitioner_id === p.id)
          const windows = p.windows[day] ?? []
          const edges = [open, ...windows.flat().map(minutes), close]
          return (
            <ul key={p.id} aria-label={known ? `${p.name}, ${count(own.length, 'visit')}` : p.name} className={`grid-col ${p.id === chosen ? '' : 'max-md:hidden'}`}>
              {known && edges.map((edge, i) => i % 2 === 0 && edges[i + 1] > edge && (
                <li key={`off-${edge}`} className="grid-item off-hours type-dense p-2 text-2xs" style={range(edge, edges[i + 1])}>
                  {!windows.length ? `Not working on ${weekday(day)}s` : edges[i + 1] - edge < 40 ? '' : i === 0 ? `Starts at ${windows[0][0]}` : i === edges.length - 2 ? 'Finished' : 'Lunch'}
                </li>
              ))}
              {own.map((v) => {
                const length = minutes(v.end) - minutes(v.start)
                const { label, Icon } = CHANNELS[v.channel]
                return (
                  <li key={v.ref} data-testid={v.mine ? 'my-visit' : undefined} className="grid-item grid-visit" style={range(minutes(v.start), minutes(v.end))}>
                    <button type="button" onClick={() => onOpen(v)} data-ref={v.ref} data-channel={v.channel} data-mine={v.mine ? '' : undefined} data-highlight={highlight === v.ref || undefined} data-arrived={arrived.get(v.ref)}
                      aria-label={v.mine ? `${v.start} to ${v.end}, ${v.service}, your booking, ${v.patient}` : `${v.start} to ${v.end}, ${v.service}, patient ${v.patient_ref}, ${label}`}
                      className="visit type-dense relative flex h-full w-full flex-col py-1.5 pe-8 ps-2 text-xs leading-[1.125rem]">
                      <span className="max-w-full shrink-0 truncate"><b className="text-base">{v.start}</b> {v.patient}</span>
                      <span className="grid-second max-w-full shrink-0 truncate font-semibold">{v.service}</span>
                      {length >= 45 && <span className="grid-second max-w-full shrink-0 truncate">{v.mine ? 'Your booking' : label}{v.moves.length > 0 && ', Moved'}</span>}
                      <Icon className="absolute end-2 top-2 size-4" strokeWidth={1.75} aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          )
        })}
        {current > open && current < close && <div className="grid-now" style={range(current, current)}><span className="sr-only">Current time, {clock(now)}</span></div>}
      </div>
    </div>
  )
}
