import { useEffect, useMemo, useRef, useState } from 'react'
import { ListChecks } from 'lucide-react'
import '@fontsource-variable/noto-sans-arabic/wght.css'
import '../demo.css'
import type { ToolStep, Visit } from '../api'
import { useMessages } from '../chatStore'
import { refresh, useClinic } from '../clinicStore'
import { BookingPanel } from '../components/BookingPanel'
import { Chat } from '../components/Chat'
import { DayStrip } from '../components/DayStrip'
import { DemoBanner } from '../components/DemoBanner'
import { StepsDrawer } from '../components/StepsDrawer'
import { ThemeToggle } from '../components/ThemeToggle'
import { Wordmark } from '../components/Wordmark'
import { panelState, slotDate } from '../panelState'

export function Demo() {
  const messages = useMessages()
  const panel = useMemo(() => panelState(messages), [messages])
  const [steps, setSteps] = useState<ToolStep[]>([])
  const [open, setOpen] = useState(false)
  const show = (trace: ToolStep[]) => {
    setSteps(trace)
    setOpen(true)
  }

  const { step } = panel
  const card = step.name === 'booked' || step.name === 'cancelled' ? step.card : null
  const picked = panel.tapped ?? messages.findLast((m) => m.action?.type === 'pick')?.action?.slot_id
  const wanted = card?.date ?? (picked && step.name !== 'start' ? slotDate(picked) : undefined)
  const { data, failed, arrived } = useClinic({ day: wanted })
  const day = wanted ?? data?.day
  // The live update can be faster than the answer: the booking lands when the panel says "booked", not before.
  const settled = useRef(new Set<string>())
  const place = (v: Visit) => `${v.ref} ${v.date} ${v.start}`
  useEffect(() => { if (data && !panel.busy) settled.current = new Set(data.appointments.filter((v) => v.mine).map(place)) })
  const shown = data && panel.busy ? { ...data, appointments: data.appointments.filter((v) => !v.mine || settled.current.has(place(v))) } : data
  const booked = step.name === 'booked' ? step.card.rows.practitioner : undefined

  return (
    <div data-kind="app" className="demo kind-ar">
      <DemoBanner />
      <header className="demo-bar">
        <Wordmark />
        <h1 tabIndex={-1} className="truncate text-base font-semibold">You are the patient</h1>
        <button type="button" onClick={() => show(messages.findLast((m) => m.role === 'assistant')?.trace ?? [])} className="btn btn-ghost btn-sm ms-auto max-md:w-11 max-md:shrink-0 max-md:px-0"><ListChecks className="size-5" strokeWidth={1.75} aria-hidden /> <span className="max-md:sr-only">What the agent did</span></button>
        <ThemeToggle />
      </header>
      <main id="content" tabIndex={-1} className="demo-main">
        <Chat messages={messages} pending={messages.at(-1)?.status === 'pending'} onShowSteps={(m) => show(m.trace)}>
          {(say) => (
            <BookingPanel panel={panel} onSend={say} working={messages.some((m) => m.role === 'assistant' && m.status === 'done')} strip={
              <div className={`stage-strip ${booked ? '' : 'max-lg:hidden'}`}>
                {(data || !failed) && <DayStrip data={shown} day={day} arrived={arrived} note={failed ? 'The agenda could not be refreshed' : data && !wanted && day !== data.today ? 'Next open day' : undefined} only={data?.practitioners.find((p) => p.name === booked)?.id} />}
                {failed && !data && <p className="flex min-h-11 flex-wrap items-center gap-x-3 text-xs">The agenda could not be loaded <button type="button" className="btn btn-secondary btn-sm" onClick={() => void refresh()}>Reload the agenda</button></p>}
              </div>
            } />
          )}
        </Chat>
      </main>
      <StepsDrawer open={open} steps={steps} onClose={() => setOpen(false)} />
    </div>
  )
}
