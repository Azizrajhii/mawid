import { minutes } from '../format'

/** The clinic's day, 09:00 to 18:00: the axis of every horizontal timetable. */
export const OPEN = 540
export const CLOSE = 1080
const pct = (min: number) => ((min - OPEN) / (CLOSE - OPEN)) * 100
export const HOURS = Array.from({ length: 10 }, (_, i) => OPEN + i * 60)
/** A block's place. One pixel free on each side, so blocks that touch in time do not melt together. */
export const at = (start: string, end: string) => ({ left: `calc(${pct(minutes(start))}% + 1px)`, width: `calc(${pct(minutes(end)) - pct(minutes(start))}% - 2px)` })
export const position = pct

/** The gaps between working windows: before, lunch, after. Empty windows give the whole day. */
export function offRanges(windows: string[][]): [number, number][] {
  const edges = [OPEN, ...windows.flat().map(minutes), CLOSE]
  const ranges: [number, number][] = []
  for (let i = 0; i < edges.length; i += 2) if (edges[i + 1] > edges[i]) ranges.push([edges[i], edges[i + 1]])
  return ranges
}

/** Hour ticks and hatched off hours. Decoration: the words are elsewhere. */
export function LaneBase({ windows }: { windows: string[][] }) {
  return (
    <>
      {offRanges(windows).map(([a, b]) => <span key={a} aria-hidden className="off-hours absolute inset-y-0" style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }} />)}
      {HOURS.map((h) => <i key={h} aria-hidden className="absolute inset-y-0 w-px bg-border-subtle" style={{ left: `${pct(h)}%` }} />)}
    </>
  )
}

/** Hour numbers above the lanes. On phones every third one. */
export function LaneAxis({ className = '', narrow }: { className?: string; /** In a small card: 17 would touch 18. */ narrow?: boolean }) {
  return (
    <div aria-hidden className={`relative h-5 ${className}`}>
      {HOURS.map((h) => <span key={h} className={`type-axis absolute top-0 text-text-muted text-[0.875rem] lg:text-[1rem] ${h === CLOSE ? '-translate-x-full' : ''} ${h % 180 ? 'max-md:hidden' : ''} ${narrow && h === CLOSE - 60 ? 'max-xl:hidden' : ''}`} style={{ left: `${pct(h)}%` }}>{String(h / 60).padStart(2, '0')}</span>)}
    </div>
  )
}
