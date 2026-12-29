import { useEffect, useRef } from 'react'
import type { DashboardData } from '../api'
import { CHANNEL } from './Dashboard'

const OPEN = 9 * 60
const CLOSE = 18 * 60
const PX = 1.2 // pixels per minute: a 30-minute visit keeps two readable lines
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const y = (t: number) => (t - OPEN) * PX
const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN + i * 60)

/** One day, one column per practitioner. */
export function Calendar({ data, day, highlight, open }: { data: DashboardData; day: string; highlight: string | null; open: boolean }) {
  const landed = useRef<HTMLLIElement>(null)
  const target = data.appointments.find((a) => a.id !== null && a.id === highlight && a.date === day)

  useEffect(() => {
    // 'nearest' moves the calendar and, on a phone, the dashboard around it. Nothing can scroll while that tab is hidden, hence `open`.
    if (target) landed.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [target?.key, open])

  return (
    <div tabIndex={0} role="region" aria-label="Agenda of the day" className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-b-3xl max-lg:max-h-[34rem]">
      <div className="sticky top-0 z-20 grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))] border-y border-line bg-surface">
        <span />
        {data.practitioners.map((p) => (
          <div key={p.id} className="min-w-0 border-s border-line px-2 py-2">
            <p className="truncate text-sm font-semibold"><span className="max-sm:hidden">{p.name}</span><span className="sm:hidden">{p.name.split(' ').slice(0, 2).join(' ')}</span></p>
            <p className="truncate text-xs text-muted">{p.role}</p>
          </div>
        ))}
      </div>
      <div className="relative grid grid-cols-[2.75rem_repeat(3,minmax(0,1fr))]" style={{ height: y(CLOSE) }}>
        <div aria-hidden>
          {HOURS.map((h) => <span key={h} className="absolute w-10 pe-1.5 text-end text-xs tabular-nums text-muted" style={{ top: y(h) + 3 }}>{h / 60}:00</span>)}
        </div>
        {HOURS.slice(1).map((h) => <i key={h} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: y(h) }} />)}
        {data.practitioners.map((p) => {
          const windows = p.windows[day] ?? []
          const edges = [OPEN, ...windows.flatMap(([a, b]) => [minutes(a), minutes(b)]), CLOSE]
          const visits = data.appointments.filter((a) => a.date === day && a.practitioner_id === p.id)
          return (
            <ul key={p.id} aria-label={`${p.name}, ${visits.length} visits`} className="relative min-w-0 border-s border-line">
              {edges.map((edge, i) => i % 2 === 0 && edges[i + 1] > edge && <li key={edge} aria-hidden className="off-hours absolute inset-x-0" style={{ top: y(edge), height: (edges[i + 1] - edge) * PX }} />)}
              {visits.map((a) => (
                <li
                  key={a.key}
                  ref={a.id && a.id === highlight ? landed : undefined}
                  data-testid={a.mine ? 'my-visit' : undefined}
                  title={`${a.start} to ${a.end}, ${a.service}, ${a.patient}, ${CHANNEL[a.channel]}`}
                  className={`absolute inset-x-0.5 scroll-my-28 overflow-hidden rounded-lg px-1.5 py-0.5 text-xs leading-[1.2] sm:inset-x-1 sm:px-2 ${
                    a.mine ? 'z-10 bg-accent text-on-accent' : 'border border-line bg-surface-3'
                  } ${a.id && a.id === highlight ? 'animate-land' : ''}`}
                  style={{ top: y(minutes(a.start)) + 1, height: (minutes(a.end) - minutes(a.start)) * PX - 2 }}
                >
                  <span className="block truncate font-semibold"><span className="tabular-nums">{a.start}</span> {a.service}</span>
                  <span className={`block truncate ${a.mine ? '' : 'text-muted'}`}>{a.patient}</span>
                </li>
              ))}
            </ul>
          )
        })}
      </div>
    </div>
  )
}
