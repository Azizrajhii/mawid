import { useEffect, useRef } from 'react'
import type { DashboardData } from '../api'
import { CHANNEL } from './Dashboard'
import { Doctor } from './Doctor'

const OPEN = 9 * 60
const CLOSE = 18 * 60
const PX = 1.6 // pixels per minute: a 30-minute visit keeps three readable lines
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const y = (t: number) => (t - OPEN) * PX
const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN + i * 60)
const COLUMNS = 'grid grid-cols-[2.5rem_repeat(3,minmax(0,1fr))] sm:grid-cols-[3.25rem_repeat(3,minmax(0,1fr))]'
const DOCTOR_TINTS = ['bg-accent-soft text-accent-text', 'bg-peach-soft text-peach-ink', 'bg-lilac-soft text-lilac-ink']

/** One day, one column per practitioner. */
export function Calendar({ data, day, highlight, open }: { data: DashboardData; day: string; highlight: string | null; open: boolean }) {
  const landed = useRef<HTMLLIElement>(null)
  const target = data.appointments.find((a) => a.id !== null && a.id === highlight && a.date === day)

  useEffect(() => {
    // Moves the dashboard to the new booking. Nothing can scroll while that tab is hidden, hence `open`.
    if (target) landed.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [target?.key, open])

  return (
    // `clip`, not `hidden`: the practitioners' names must stick to the top of the scrolling dashboard.
    <div role="group" aria-label="Agenda of the day" className="overflow-clip rounded-[10px] border border-line bg-surface-2">
      <div className={`${COLUMNS} sticky top-0 z-20 border-b border-line bg-surface`}>
        <span className="eyebrow grid place-items-center max-sm:invisible">Time</span>
        {data.practitioners.map((p, i) => (
          <div key={p.id} className="flex min-w-0 items-center gap-2 border-s border-line px-1.5 py-2 sm:px-2">
            <span className="max-xl:hidden"><Doctor name={p.name} tint={DOCTOR_TINTS[i]} /></span>
            <div className="min-w-0">
              <p className="truncate text-[0.8125rem] font-bold leading-tight"><span className="max-sm:hidden">{p.name}</span><span className="sm:hidden">{p.name.split(' ').slice(0, 2).join(' ')}</span></p>
              <p className="truncate text-xs text-muted">{p.role}</p>
            </div>
          </div>
        ))}
      </div>
      <div className={`${COLUMNS} relative`} style={{ height: y(CLOSE) }}>
        <div aria-hidden>
          {HOURS.map((h) => <span key={h} className="absolute w-10 text-center font-mono text-xs text-muted sm:w-13" style={{ top: y(h) + 4 }}>{String(h / 60).padStart(2, '0')}:00</span>)}
        </div>
        {HOURS.slice(1).map((h) => <i key={h} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: y(h) }} />)}
        {data.practitioners.map((p) => {
          const windows = p.windows[day] ?? []
          const edges = [OPEN, ...windows.flatMap(([a, b]) => [minutes(a), minutes(b)]), CLOSE]
          const visits = data.appointments.filter((a) => a.date === day && a.practitioner_id === p.id)
          return (
            <ul key={p.id} aria-label={`${p.name}, ${visits.length} visits`} className="relative min-w-0 border-s border-line">
              {edges.map((edge, i) => i % 2 === 0 && edges[i + 1] > edge && <li key={edge} aria-hidden className="off-hours absolute inset-x-0" style={{ top: y(edge), height: (edges[i + 1] - edge) * PX }} />)}
              {visits.map((a) => {
                const fresh = a.id !== null && a.id === highlight
                return (
                  <li
                    key={a.key}
                    ref={fresh ? landed : undefined}
                    data-testid={a.mine ? 'my-visit' : undefined}
                    title={`${a.start} to ${a.end}, ${a.service}, ${a.patient}, ${CHANNEL[a.channel].label}`}
                    className={`absolute inset-x-0.5 scroll-my-20 overflow-hidden rounded border-s-3 px-1.5 text-xs leading-[0.875rem] sm:inset-x-1 ${
                      a.mine ? 'z-10 border border-s-3 py-px border-accent bg-accent-soft text-accent-text' : `py-0.5 ${CHANNEL[a.channel].block}`
                    } ${fresh ? 'animate-land shadow-[0_3px_11px_rgb(8_127_120/0.14)]' : ''}`}
                    style={{ top: y(minutes(a.start)) + 1, height: (minutes(a.end) - minutes(a.start)) * PX - 2 }}
                  >
                    <p className="truncate font-bold"><span className="tabular-nums">{a.start}</span> {fresh ? <span className="uppercase"><span className="sm:hidden">New</span><span className="max-sm:hidden"><span className="max-xl:hidden">· Just </span>booked</span></span> : a.patient}</p>
                    {fresh && <p className="truncate font-bold">{a.patient}</p>}
                    <p className="truncate">{a.service}</p>
                    {!fresh && <p className="truncate">{CHANNEL[a.channel].label}</p>}
                  </li>
                )
              })}
            </ul>
          )
        })}
      </div>
    </div>
  )
}
