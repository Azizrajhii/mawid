import { Link } from 'react-router'
import type { ToolStep } from '../api'
import { count, longDate } from '../format'
import { RULES, TOOLS } from '../toolLabels'
import { Sheet } from './Sheet'

const BY = { model: 'chosen by the AI', code: 'run by code', rules: 'offline rules' }
const ARGS: Record<string, string> = { service: 'treatment', topic: 'topic', date_from: 'from', date_to: 'to', practitioner: 'practitioner', part_of_day: 'time of day', around_time: 'around', slot_id: 'time', new_slot_id: 'time', patient_name: 'name', phone: 'phone', notes: 'note', appointment_id: 'booking', reason: 'reason' }

/** "amel-20261230-0900" is a date and a time. */
function readable(value: unknown) {
  const slot = /^[a-z]+-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(String(value))
  if (slot) return `${longDate(`${slot[1]}-${slot[2]}-${slot[3]}`)}, ${slot[4]}:${slot[5]}`
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? longDate(String(value)) : String(value)
}

/** What the agent really did for one message. */
export function StepsDrawer({ open, steps, onClose }: { open: boolean; steps: ToolStep[]; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="What the agent did">
      <p className="text-text-muted">The AI never writes in the agenda itself. It asks for a tool, the code checks the request against the clinic's rules, then answers.</p>
      <h3 className="mt-6 text-lg font-semibold">For this message</h3>
      {steps.length ? (
        <ol className="mt-3" aria-label={count(steps.length, 'step')}>
          {steps.map((s, i) => (
            <li key={i} data-testid="tool-step" className="relative border-s border-border pb-6 ps-5 last:border-transparent last:pb-0">
              <span aria-hidden className="absolute -start-[4.5px] top-1.5 size-2 rounded-full bg-text" />
              <p className="text-lg font-semibold leading-snug">{TOOLS[s.name]?.label ?? s.name}</p>
              <p className="text-2xs text-text-muted">{s.name}, {BY[s.by]}</p>
              {Object.keys(s.args).length > 0 && (
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
                  {Object.entries(s.args).map(([k, v]) => (
                    <div key={k} className="contents"><dt className="text-text-muted">{ARGS[k] ?? k.replaceAll('_', ' ')}</dt><dd className="min-w-0 break-words" dir="auto">{readable(v)}</dd></div>
                  ))}
                </dl>
              )}
              <p className="mt-2 break-words">Result: {s.result}</p>
            </li>
          ))}
        </ol>
      ) : <p className="mt-2">No tool was used for this message. The steps appear here when the agent uses one.</p>}

      <h3 className="mt-8 text-lg font-semibold">Enforced by code</h3>
      <dl className="mt-2">
        {RULES.map((rule) => <div key={rule.risk} className="border-t border-border py-3"><dt className="font-semibold">{rule.risk}</dt><dd className="text-text-muted">{rule.code}</dd></div>)}
      </dl>
      <Link to="/how-it-works" className="link link-row">How it works</Link>
      <p className="mt-2 text-2xs text-text-muted">A demo with a fictional clinic, not a medical service.</p>
    </Sheet>
  )
}
