import { useEffect, useRef } from 'react'
import { ArrowLeftRight, CalendarDays, CalendarX, Check, Info, ListChecks, Phone, Search, ShieldAlert, Tags, Wrench, X, type LucideIcon } from 'lucide-react'
import type { ToolStep } from '../api'

const TOOLS: Record<string, [string, LucideIcon]> = {
  list_services: ['Looked up treatments and prices', Tags],
  get_clinic_info: ['Looked up clinic information', Info],
  find_slots: ['Searched the agenda for free slots', CalendarDays],
  book_appointment: ['Booking', Check],
  find_my_appointments: ["Looked up the patient's appointments", Search],
  reschedule_appointment: ['Moving an appointment', ArrowLeftRight],
  cancel_appointment: ['Cancelling an appointment', CalendarX],
  handoff_to_human: ['Asked the staff to call back', Phone],
  safety_check: ['Safety check', ShieldAlert],
}
const BY = { model: 'chosen by the model', code: 'run by code', rules: 'offline rules' }
const RULES = [
  'No double booking: the database refuses a second one',
  "The patient's yes before every change",
  'Every time, price and date comes from a tool',
  'Danger signs always get the 190 (SAMU) message',
]

/** What the agent really did for one message. Native dialog: focus trap and Escape come with it. */
export function StepsDrawer({ steps, onClose }: { steps: ToolStep[] | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (steps) dialog.current?.showModal()
    else dialog.current?.close()
  }, [steps])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-labelledby="steps-title"
      className="ms-auto me-0 h-dvh max-h-none w-full max-w-[28.75rem] bg-surface text-sm text-text open:animate-slide"
    >
      <div className="min-h-full px-5 py-6 sm:px-6.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Transparent by design</p>
            <h2 id="steps-title" className="title mt-1 text-[1.625rem]">How Mawid works<span className="text-accent">.</span></h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="icon-button"><X className="size-5" aria-hidden /></button>
        </div>
        <p className="mt-2 leading-relaxed text-muted">The model never touches the agenda itself. It asks for a tool, the server checks the request against the clinic's rules, and only the result reaches the patient.</p>

        <h3 className="eyebrow mb-4 mt-6">Steps for the message</h3>
        {steps?.length ? (
          <ol className="ms-[1.0625rem] grid gap-5 border-s border-line">
            {steps.map((s, i) => {
              const [title, Icon] = TOOLS[s.name] ?? [s.name, Wrench]
              return (
                <li key={i} className="relative ps-7" data-testid="tool-step">
                  <span aria-hidden className="absolute -start-[1.0625rem] top-0 grid size-[2.125rem] place-items-center rounded-[10px] border border-line bg-surface text-accent-text"><Icon className="size-4" /></span>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <code className="font-mono text-[0.8125rem] font-medium">{s.name}</code>
                    <span className="rounded-md bg-mint-soft px-1.5 py-0.5 text-xs font-bold text-mint-ink">{BY[s.by]}</span>
                  </div>
                  <p className="mt-1 text-muted">{title}</p>
                  {Object.keys(s.args).length > 0 && (
                    <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[0.8125rem]">
                      {Object.entries(s.args).map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="text-muted">{k.replaceAll('_', ' ')}</dt>
                          <dd className="min-w-0 break-words">{String(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="mt-1.5 font-semibold"><span className="font-normal text-muted">Result: </span>{s.result}</p>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="rounded-xl border border-line bg-surface-2 p-3.5">{steps && 'No tool was used yet. Send a message, and the tools the agent used for it will be listed here.'}</p>
        )}

        <section className="mt-6 rounded-xl border border-line bg-surface-2 px-3.5 pb-1.5 pt-3.5">
          <h3 className="eyebrow mb-2.5 flex items-center gap-2"><ListChecks className="size-4" aria-hidden /> Enforced by code</h3>
          <ul>
            {RULES.map((rule) => <li key={rule} className="flex items-center gap-2.5 border-t border-line py-2.5 text-[0.8125rem] font-bold"><span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-text"><Check className="size-3.5" /></span>{rule}</li>)}
          </ul>
        </section>
        <p className="mt-4 flex gap-2 text-xs leading-relaxed text-muted"><Info className="mt-0.5 size-4 shrink-0 text-accent-text" aria-hidden /> A portfolio demo with a fictional clinic, not a medical service.</p>
      </div>
    </dialog>
  )
}
