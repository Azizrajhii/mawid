import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchDashboard, type DashboardData } from './api'

const POLL_MS = 5000

/** The clinic's agenda for the week of `day`, kept fresh by SSE, or by polling where streams are not available. */
export function useDashboard(day: string | undefined) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const call = ++latest.current
    try {
      const fresh = await fetchDashboard(day)
      if (call !== latest.current) return // a newer request is on its way
      setData(fresh)
      setFailed(false)
    } catch {
      if (call === latest.current) setFailed(true)
    }
  }, [day])

  useEffect(() => void refresh(), [refresh])

  const live = data?.live
  useEffect(() => {
    if (!live) return
    let stop = () => {}
    const start = () => {
      stop()
      if (document.hidden) return // a background tab costs nothing
      if (live === 'poll') {
        const timer = setInterval(() => void refresh(), POLL_MS)
        stop = () => clearInterval(timer)
      } else {
        const source = new EventSource('/api/dashboard/stream')
        source.onmessage = (e) => (JSON.parse(e.data as string) as { type: string }).type === 'version' && void refresh()
        stop = () => source.close()
      }
    }
    const onVisible = () => {
      if (!document.hidden) void refresh()
      start()
    }
    start()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [live, refresh])

  return { data, failed, refresh }
}
