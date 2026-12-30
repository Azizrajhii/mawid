import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Check, LoaderCircle, PhoneCall } from 'lucide-react'
import { announce } from '../../announce'
import { ApiError, fetchCallbacks, setCallback, type Callback } from '../../api'
import { setOpenCallbacks, useClinic } from '../../clinicStore'
import { ChannelMark, YoursTag } from '../../components/Marks'
import { clock, dayDate } from '../../format'
import { LoadFailed, PageHead } from './Shell'

export function Callbacks() {
  const { data } = useClinic()
  const version = data?.version
  const [list, setList] = useState<Callback[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [reset, setReset] = useState(false)
  // Open ones first, decided when the page opens. After that a row never moves under the visitor's hand.
  const order = useRef<number[]>([])

  const load = useCallback(() => {
    setFailed(false)
    fetchCallbacks().then(({ callbacks }) => {
      const known = new Set(order.current)
      const ids = new Set(callbacks.map((c) => c.id))
      const fresh = callbacks.filter((c) => !known.has(c.id)).sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at) || b.created_at.localeCompare(a.created_at)).map((c) => c.id)
      order.current = [...fresh, ...order.current.filter((id) => ids.has(id))]
      setList(callbacks)
    }, () => setFailed(true))
  }, [])
  useEffect(load, [load, version])

  const update = (callback: Callback, open: number) => {
    setList((all) => all?.map((c) => (c.id === callback.id ? callback : c)) ?? null)
    setOpenCallbacks(open)
    announce(`${callback.done_at ? 'Marked as done' : 'Reopened'}. ${open} open.`)
  }
  const rows = order.current.map((id) => list?.find((c) => c.id === id)).filter((c) => c !== undefined)
  const open = rows.filter((c) => !c.done_at).length
  return (
    <>
      <PageHead title="Call-backs" />
      <p className="mb-5 max-w-[65ch] text-text-muted">Patients the agent passed on to the staff. Everyone using the demo shares this list.</p>
      {reset && <p className="mb-4 font-semibold">The nightly reset cleared this list. It has been reloaded.</p>}
      {failed && !list ? <LoadFailed title="The call-back list could not be loaded" onRetry={load} /> : !list ? <p className="sr-only">Loading call-backs</p> : !rows.length ? (
        <div className="flex flex-col items-start gap-1 border-t border-border py-8">
          <h2 className="text-lg font-semibold">Nobody is waiting for a call.</h2>
          <p>To create a call-back, ask for a person in the demo chat.</p>
          <Link to="/demo" className="link link-row">Open the demo chat</Link>
        </div>
      ) : (
        <>
          <p className="mb-2 text-lg font-semibold">{open ? `${open} open` : 'All done'}</p>
          <ul className="callbacks">
            {rows.map((c) => <Row key={c.id} item={c} today={data?.today ?? ''} onChange={update} onGone={() => { setReset(true); load() }} />)}
          </ul>
          {rows.length <= 3 && <div className="mt-4 flex flex-col items-start"><p className="text-text-muted">To create a call-back, ask for a person in the demo chat.</p><Link to="/demo" className="link link-row">Open the demo chat</Link></div>}
        </>
      )}
    </>
  )
}

function Row({ item: c, today, onChange, onGone }: { item: Callback; today: string; onChange: (callback: Callback, open: number) => void; onGone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const done = !!c.done_at
  const label = `${done ? 'Undo' : 'Mark as done'}: ${c.reason.slice(0, 60)}`

  async function toggle() {
    if (busy) return // aria-disabled keeps the focus here, so the guard is this line
    setBusy(true)
    setError('')
    try {
      const { callback, open } = await setCallback(c.id, done ? 'undo' : 'done')
      onChange(callback, open)
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0
      if (status === 404) onGone()
      setError(status === 429 ? 'Too many changes. Wait a few minutes.' : 'Not saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li data-testid="callback-row" data-done={done || undefined} className="panel callback">
      <span aria-hidden className="callback-icon"><PhoneCall className="size-5" strokeWidth={1.75} /></span>
      <p className="leading-tight"><span className="type-time text-xl">{clock(c.created_at)}</span><span className="block text-2xs text-text-muted">{c.created_at.startsWith(today) ? 'Today' : dayDate(c.created_at)}</span></p>
      <div className="min-w-0">
        <p dir="auto" className="max-w-[65ch] break-words text-lg leading-snug">{c.reason}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"><span>{c.phone ?? 'No number yet'}</span><ChannelMark channel={c.channel} />{c.mine && <YoursTag />}{done && <span className="inline-flex items-center gap-1 font-semibold text-success-ink"><Check className="size-4" aria-hidden /> Done {clock(c.done_at!)}</span>}</p>
        <p role={error ? 'alert' : undefined} className="text-xs font-semibold text-danger empty:hidden">{error}</p>
      </div>
      <div className="col-start-2 max-md:mt-3 md:col-start-4 md:row-start-1">
        <button type="button" onClick={() => void toggle()} aria-disabled={busy || undefined} aria-busy={busy || undefined} aria-label={label} className={`btn btn-sm w-full ${done ? 'btn-ghost' : 'btn-secondary'}`}>{busy && <LoaderCircle className="spinner size-4" aria-hidden />}<span className="callback-action"><span key={String(done)}>{done ? 'Undo' : 'Mark as done'}</span></span></button>
      </div>
    </li>
  )
}
