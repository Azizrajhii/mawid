import type { Visit } from '../api'
import { CHANNELS } from '../channels'
import { dayDate, dayTime, stamp } from '../format'

/** What happened to a visit, oldest first, with the database's own timestamps. */
export function VisitHistory({ visit: v }: { visit: Visit }) {
  const first = v.moves[0]?.from ?? `${v.date}T${v.start}`
  const events = [
    { text: `Booked for ${dayDate(first)} at ${first.slice(11, 16)}`, meta: `on ${stamp(v.booked_at)}, ${CHANNELS[v.channel].label}` },
    ...v.moves.map((m) => ({ text: `Moved from ${dayTime(m.from)} to ${dayTime(m.to)}`, meta: `on ${stamp(m.at)}` })),
    ...(v.cancelled_at ? [{ text: 'Cancelled', meta: `on ${stamp(v.cancelled_at)}` }] : []),
  ]
  return (
    <ol data-testid="visit-history" className="ps-1">
      {events.map((e, i) => (
        <li key={i} className="relative border-s border-border pb-4 ps-5 leading-snug last:border-transparent last:pb-0">
          <span aria-hidden className="absolute -start-[4.5px] top-1 size-2 rounded-full bg-text" />
          <p>{e.text}</p><p className="text-xs text-text-muted">{e.meta}</p>
        </li>
      ))}
    </ol>
  )
}
