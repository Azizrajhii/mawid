import { CircleCheck, CopyX, HeartPulse, SearchCheck } from 'lucide-react'
import { RULES } from '../toolLabels'

const ICONS = [CopyX, CircleCheck, SearchCheck, HeartPulse] // in the order of RULES

/** `detailed` adds how the code does it: for /how-it-works. */
export function RulesTable({ detailed }: { detailed?: boolean }) {
  return (
    <table className="w-full table-fixed border-collapse text-start">
      <colgroup><col className="w-[42%]" /><col /></colgroup>
      <thead className="text-start text-xs text-text-muted">
        <tr><th scope="col" className="pb-3 pe-4 text-start font-normal">What could go wrong</th><th scope="col" className="pb-3 text-start font-normal">What the code does</th></tr>
      </thead>
      <tbody>
        {RULES.map((rule, i) => {
          const Icon = ICONS[i]
          return (
          <tr key={rule.risk} className={`border-t align-top ${i ? 'border-border' : 'border-text'}`}>
            <th scope="row" className="py-5 pe-4 text-start text-lg font-semibold leading-snug md:pe-8"><span className="flex gap-4"><Icon className="mt-0.5 size-6 shrink-0 max-md:hidden" strokeWidth={1.75} aria-hidden />{rule.risk}</span></th>
            <td className="py-5 text-base leading-normal">
              <p className={detailed ? '' : 'text-text-muted'}>{rule.code}</p>
              {detailed && <p className="mt-2 text-xs text-text-muted">{rule.how}</p>}
            </td>
          </tr>
          )
        })}
      </tbody>
    </table>
  )
}
