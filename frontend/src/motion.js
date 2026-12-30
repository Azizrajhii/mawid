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

/* ---- the one orchestrated moment: the hero window on / (07 2.2). WAAPI only; the markup is the end state. ---- */
export const HERO = { msgAt: 80, pickAt: 420, pickFor: 160, takeoff: 640, minFlight: 440, maxFlight: 720 }
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const EASE_TRAVEL = 'cubic-bezier(0.5, 0, 0.15, 1)'

/** a: rect of the picked cell, b: rect of the target block. Nothing is scaled, so text never distorts: the box is clipped. */
export function flightPlan(a, b, radius = '6px') {
  const dx = a.left - b.left
  const dy = a.top - b.top
  const width = Math.max(a.width, b.width)
  const height = Math.max(a.height, b.height)
  const clip = (r) => `inset(0px ${width - r.width}px ${height - r.height}px 0px round ${radius})`
  const duration = Math.round(Math.min(HERO.maxFlight, Math.max(HERO.minFlight, 360 + Math.hypot(dx, dy) * 0.65)))
  return { dx, dy, width, height, clipFrom: clip(a), clipTo: clip(b), duration, lift: Math.round(Math.min(40, Math.abs(dx) * 0.08)) }
}

/**
 * Call in a layout effect (before first paint). Returns end(): jumps to the finished picture, safe to call twice.
 * Every hold on the block has a finite length, so it reappears even if no timer or callback ever runs.
 */
export function flyHero(root) {
  const msg = root?.querySelector('.scene-msg')
  const cell = root?.querySelector('[data-picked]')
  const block = root?.querySelector('.scene-block')
  if (!cell || !block?.animate || reducedMotion() || document.hidden) return () => {}

  const running = []
  const timers = []
  const added = []
  let resized
  const play = (el, frames, options) => {
    const a = el.animate(frames, options)
    running.push(a)
    return a
  }
  const end = () => {
    timers.forEach(clearTimeout)
    running.forEach((a) => a.cancel())
    added.forEach((n) => n.remove())
    resized?.disconnect()
    document.fonts?.removeEventListener('loadingdone', end)
    document.removeEventListener('visibilitychange', end)
    delete root.dataset.play
  }

  const takeoff = (hold) => {
    const a = cell.getBoundingClientRect()
    const b = block.getBoundingClientRect()
    if (document.fonts?.status === 'loading' || !a.width || !b.width) return end()
    const o = root.getBoundingClientRect()
    const plan = flightPlan(a, b, getComputedStyle(block).borderTopLeftRadius)

    const fly = block.cloneNode(true)
    fly.classList.remove('scene-block')
    fly.classList.add('scene-fly')
    fly.setAttribute('aria-hidden', 'true')
    Object.assign(fly.style, {
      left: `${b.left - o.left - root.clientLeft}px`, top: `${b.top - o.top - root.clientTop}px`,
      right: 'auto', bottom: 'auto', width: `${plan.width}px`, height: `${plan.height}px`, margin: '0',
    })
    root.append(fly)
    added.push(fly)

    const { duration } = plan
    const flight = play(fly, [
      { transform: `translate(${plan.dx}px, ${plan.dy}px)`, clipPath: plan.clipFrom, visibility: 'visible' },
      { transform: 'translate(0px, 0px)', clipPath: plan.clipTo, visibility: 'visible' },
    ], { duration, easing: EASE_TRAVEL })
    if (plan.lift) {
      play(fly, [
        { transform: 'translateY(0px)', easing: 'ease-out' },
        { transform: `translateY(${-plan.lift}px)`, easing: 'ease-in' },
        { transform: 'translateY(0px)' },
      ], { duration, composite: 'add' })
    }
    play(fly, [{ opacity: 0 }, { opacity: 1 }], { duration: 90 })
    hold.cancel()
    play(block, [{ opacity: 0 }, { opacity: 0 }], { duration })
    flight.onfinish = end

    // From here on a change of layout ends the moment. Before takeoff it does not matter: nothing is measured yet.
    const { offsetWidth: w, offsetHeight: h } = root
    resized = new ResizeObserver(() => { if (root.offsetWidth !== w || root.offsetHeight !== h) end() })
    resized.observe(root)
    document.fonts?.addEventListener('loadingdone', end)
  }

  try {
    root.dataset.play = ''
    if (msg) play(msg, [{ transform: 'translateY(8px)' }, { transform: 'none' }], { delay: HERO.msgAt, duration: 240, easing: EASE_OUT, fill: 'backwards' })
    const pick = { delay: HERO.pickAt, duration: HERO.pickFor, easing: EASE_OUT, fill: 'backwards' }
    play(cell, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], pick)

    // The empty place it is going to: same position rules as the block, so it follows any reflow by itself.
    const target = block.cloneNode(false)
    target.classList.remove('scene-block')
    target.classList.add('scene-target')
    target.removeAttribute('data-mine')
    target.removeAttribute('data-channel')
    block.before(target)
    added.push(target)
    play(target, [{ opacity: 0 }, { opacity: 1 }], { ...pick, fill: 'both' })

    const hold = play(block, [{ opacity: 0 }, { opacity: 0 }], { duration: HERO.takeoff + 200 })
    document.addEventListener('visibilitychange', end)
    timers.push(setTimeout(() => { try { takeoff(hold) } catch { end() } }, HERO.takeoff))
    timers.push(setTimeout(end, HERO.takeoff + HERO.maxFlight + 300))
  } catch {
    end()
  }
  return end
}
