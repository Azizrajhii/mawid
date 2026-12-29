import { useEffect, useSyncExternalStore } from 'react'
import { fetchDashboard, type DashboardData } from './api'
import { ARRIVAL_MS, createArrivals } from './motion'

const POLL_MS = 5000

export interface ClinicQuery { day?: string; booking?: string }
interface Snapshot {
  /** The last answer. It stays while a new query loads, so counts never blank. */
  data: DashboardData | null
  /** The query `data` answers. */
  loaded: ClinicQuery
  failed: boolean
  /** Visits that just arrived or changed: ref to kind. The one source for arrival motion. */
  arrived: ReadonlyMap<string, 'new' | 'changed'>
}

let snapshot: Snapshot = { data: null, loaded: {}, failed: false, arrived: new Map() }
let query: ClinicQuery = {}
const listeners = new Set<() => void>()
const arrivals = createArrivals()

function set(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach((listener) => listener())
}

let latestCall = 0
export async function refresh() {
  const call = ++latestCall
  const asked = query
  try {
    const data = await fetchDashboard(asked)
    if (call !== latestCall) return // a newer request is on its way
    const fresh = arrivals(data.latest)
    set({ data, loaded: asked, failed: false, ...(fresh.length > 0 && { arrived: new Map([...snapshot.arrived, ...fresh.map((f) => [f.ref, f.kind] as const)]) }) })
    if (fresh.length) setTimeout(() => set({ arrived: new Map([...snapshot.arrived].filter(([ref]) => !fresh.some((f) => f.ref === ref))) }), ARRIVAL_MS)
    connect()
  } catch {
    if (call === latestCall) set({ failed: true })
  }
}

let queued = false
/** One request, however many components ask in the same tick. */
function refreshSoon() {
  if (queued) return
  queued = true
  queueMicrotask(() => {
    queued = false
    if (listeners.size) void refresh()
  })
}

/* ---- one live connection, SSE or polling, only while someone is looking ---- */
let disconnect: (() => void) | null = null
function connect() {
  if (disconnect || document.hidden || !listeners.size || !snapshot.data) return
  if (snapshot.data.live === 'poll') {
    const timer = setInterval(() => void refresh(), POLL_MS)
    disconnect = () => clearInterval(timer)
    return
  }
  const source = new EventSource('/api/dashboard/stream')
  let retry: ReturnType<typeof setTimeout>
  source.onmessage = (e) => (JSON.parse(e.data as string) as { type: string }).type === 'version' && void refresh()
  source.onerror = () => {
    void refresh() // the stream also ends normally every minute: only a failed request means "lost"
    if (source.readyState === EventSource.CLOSED) retry = setTimeout(() => { stop(); connect() }, POLL_MS)
  }
  disconnect = () => {
    clearTimeout(retry)
    source.close()
  }
}
function stop() {
  disconnect?.()
  disconnect = null
}
function onVisibility() {
  stop()
  if (!document.hidden) refreshSoon()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', onVisibility)
    refreshSoon()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    document.removeEventListener('visibilitychange', onVisibility)
    stop()
  }
}

/** The clinic's live data. A page passes its query; the shell only listens. */
export function useClinic(wanted?: ClinicQuery): Snapshot {
  const current = useSyncExternalStore(subscribe, () => snapshot)
  const asks = wanted !== undefined
  const day = wanted?.day
  const booking = wanted?.booking
  useEffect(() => {
    if (!asks || (query.day === day && query.booking === booking)) return
    query = { day, booking }
    refreshSoon()
  }, [asks, day, booking])
  return current
}

/** The server's answer to "mark as done" already holds the new count. */
export function setOpenCallbacks(open: number) {
  if (snapshot.data) set({ data: { ...snapshot.data, kpis: { ...snapshot.data.kpis, callbacks_open: open } } })
}
