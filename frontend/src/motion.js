// Mawid motion helpers. Framework-neutral ES module, no dependencies.

/** How long the store keeps data-arrived on a row or block. Same as --dur-tint. */
export const ARRIVAL_MS = 1600

export const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth')

/**
 * Decides which visits are new or changed. Feed it `data.latest` on every response (SSE or poll).
 * The first response, an unchanged one, and a response sharing no ref with what was seen (nightly reset,
 * long hidden tab) return [].
 * @returns {(rows: Array<{ref:string,status:string,date:string,start:string,practitioner_id:string,booked_at:string}>) => Array<{ref:string,kind:'new'|'changed'}>}
 */
export function createArrivals() {
  const seen = new Map()
  let newest = null // latest booked_at ever seen; an older unknown row only slid into the window
  return (rows) => {
    const quiet = newest === null || (seen.size > 0 && rows.length > 0 && !rows.some((r) => seen.has(r.ref)))
    const out = []
    let max = newest ?? ''
    for (const r of rows) {
      const state = `${r.status} ${r.date} ${r.start} ${r.practitioner_id}`
      const before = seen.get(r.ref)
      if (!quiet) {
        if (before === undefined) {
          if (r.booked_at >= newest) out.push({ ref: r.ref, kind: 'new' })
        } else if (before !== state) out.push({ ref: r.ref, kind: 'changed' })
      }
      seen.set(r.ref, state)
      if (r.booked_at > max) max = r.booked_at
    }
    newest = max
    return out
  }
}

const played = new Set()
/** Once per page load. Read during render with hasPlayed, record in an effect with markPlayed (StrictMode safe). */
export const hasPlayed = (id) => played.has(id)
export const markPlayed = (id) => void played.add(id)

/** Day or week change. step: 1 forward, -1 back. Never call it for a poll or on first mount. */
export function swapIn(el, step = 1) {
  if (!el?.animate || reducedMotion()) return
  const x = 8 * Math.sign(step) * (getComputedStyle(el).direction === 'rtl' ? -1 : 1)
  el.animate([{ opacity: 0.4, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }],
    { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
}

/** Call-back count badge, only when the number goes up. */
export function bump(el) {
  if (!el?.animate || reducedMotion()) return
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }],
    { duration: 240, easing: 'ease-out' })
}
