import { useRef, useState, type KeyboardEvent } from 'react'
import { Check, X } from 'lucide-react'
import { CATEGORIES, LANGUAGES } from '../data/evalLabels'
import { FAMILIES, familyOf } from '../data/evalFamilies'
import { scenarios, total } from '../data/evaluation.json'

const DOTS = FAMILIES.flatMap((f) => scenarios.filter((s) => familyOf(s.category).id === f.id))

/** Every test conversation is one dot, in the colour of its group. One tab stop, then the arrow keys. */
export function ScenarioDots() {
  const [selected, setSelected] = useState<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const at = selected ?? 0
  const shown = selected === null ? null : DOTS[selected]

  function onKeyDown(e: KeyboardEvent) {
    const dots = [...grid.current!.children] as HTMLElement[]
    const row = dots.filter((d) => d.offsetTop === dots[0].offsetTop).length
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row, Home: -at, End: DOTS.length - 1 - at }[e.key]
    if (step === undefined) return
    e.preventDefault()
    dots[at + step]?.focus() // past the edge: stay
  }

  return (
    <div>
      <div ref={grid} role="group" aria-label={`The ${total} test conversations. Use the arrow keys to move.`} data-testid="scenario-dots" className="dots" onKeyDown={onKeyDown}>
        {DOTS.map((s, i) => (
          <button key={s.id} type="button" className="dot" data-family={familyOf(s.category).id} data-failed={!s.passed || undefined} data-selected={i === selected || undefined} tabIndex={i === at ? 0 : -1}
            aria-label={`${s.id}, ${CATEGORIES[s.category]}, ${LANGUAGES[s.lang]}, ${s.passed ? 'passed' : 'not passed'}`}
            onClick={() => setSelected(i)} onFocus={() => setSelected(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setSelected(i)}>
            <span>{s.passed ? <Check strokeWidth={2.5} aria-hidden /> : <X strokeWidth={2.5} aria-hidden />}</span>
          </button>
        ))}
      </div>
      <p data-testid="dot-detail" className="dot-detail">
        {shown ? <><b>{shown.id}</b><span>{CATEGORIES[shown.category]}</span><span>{LANGUAGES[shown.lang]}</span>{shown.passed && <span className="inline-flex items-center gap-1.5"><Check className="size-4" strokeWidth={2.5} aria-hidden />Passed</span>}</> : <span className="text-text-muted">Point at a dot, tap it or use the arrow keys to see which test it is.</span>}
      </p>
    </div>
  )
}
