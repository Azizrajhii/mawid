import { useEffect, useRef } from 'react'
import { Cpu, ShieldCheck, X } from 'lucide-react'
import type { ToolStep } from '../api'

const TITLES: Record<string, string> = {
  list_services: 'Looked up treatments and prices',
  get_clinic_info: 'Looked up clinic information',
  find_slots: 'Searched the agenda for free slots',
  book_appointment: 'Booking',
  find_my_appointments: "Looked up the patient's appointments",
  reschedule_appointment: 'Moving an appointment',
  cancel_appointment: 'Cancelling an appointment',
  handoff_to_human: 'Asked the staff to call back',
  safety_check: 'Safety check',
}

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
      className="ms-auto me-0 h-dvh max-h-none w-full max-w-md bg-surface text-text open:animate-slide"
    >
      <div className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 id="steps-title" className="text-xl font-semibold">How it works</h2>
          <button onClick={onClose} aria-label="Close" className="-m-2 grid size-11 place-items-center rounded-full hover:bg-surface-3"><X className="size-5" aria-hidden /></button>
        </div>
        <p className="text-muted">The model never touches the agenda itself. It asks for a tool, the server checks the request against the clinic's rules, and only the result reaches the patient.</p>

        {steps?.length ? (
          <section>
            <h3 className="mb-3 font-semibold">Steps for this message</h3>
            <ol className="grid gap-3">
              {steps.map((s, i) => (
                <li key={i} className="rounded-2xl border border-line bg-surface-2 p-3.5" data-testid="tool-step">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium">{TITLES[s.name] ?? s.name}</p>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[0.8125rem] text-muted">
                      {s.by === 'model' ? <Cpu className="size-3.5" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />}
                      {s.by === 'model' ? 'chosen by the model' : s.by === 'code' ? 'run by code' : 'offline rules'}
                    </span>
                  </div>
                  <code className="mt-1 block text-[0.8125rem] text-accent-text">{s.name}</code>
                  {Object.keys(s.args).length > 0 && (
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                      {Object.entries(s.args).map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="text-muted">{k.replaceAll('_', ' ')}</dt>
                          <dd className="break-words">{String(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="mt-2 border-t border-line pt-2 text-sm"><span className="text-muted">Result: </span>{s.result}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <p className="rounded-2xl border border-line bg-surface-2 p-3.5">Send a message first. The tools the agent used for it will be listed here.</p>
        )}

        <section>
          <h3 className="mb-2 font-semibold">Enforced by code, not by the prompt</h3>
          <ul className="grid list-disc gap-1.5 ps-5 text-muted marker:text-line-strong">
            <li>No double booking: the database refuses a second one.</li>
            <li>Nothing is booked, moved or cancelled without the patient's yes.</li>
            <li>Every time, price and date in a reply must come from a tool.</li>
            <li>Danger signs always get the 190 (SAMU) message.</li>
          </ul>
        </section>
      </div>
    </dialog>
  )
}
