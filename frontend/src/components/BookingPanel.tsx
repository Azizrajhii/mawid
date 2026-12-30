import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarPlus, Check, LoaderCircle } from 'lucide-react'
import type { Action, Rows } from '../api'
import { chunks } from '../chunks'
import { htmlLang, labels } from '../i18n'
import type { Panel } from '../panelState'
import { SlotPicker } from './SlotPicker'

interface Props {
  panel: Panel
  /** The day strip: one element, between the booked date and its buttons on phones, below everything on desktop. */
  strip: ReactNode
  onSend: (text: string, action?: Action) => void
}

/** The conversation holds the words; this panel holds the one next step, always in the same place. */
export function BookingPanel({ panel, strip, onSend }: Props) {
  const { step, message, quick, active, busy, tapped } = panel
  const lang = message?.lang ?? 'en'
  const t = labels[lang]
  const key = message?.id ?? 0
  const [first] = useState(key)
  const enter = key !== first ? '' : undefined
  const attributes = { lang: htmlLang[lang], dir: lang === 'ar' ? 'rtl' : 'ltr', 'data-enter': enter } as const
  const chips = (items: string[]) => items.length > 0 && (
    <div role="group" aria-label="Suggestions" className="flex flex-wrap gap-2">
      {items.map((q) => <button key={q} type="button" dir="auto" disabled={!active} onClick={() => onSend(q)} className="btn btn-secondary btn-sm type-dense">{q}</button>)}
    </div>
  )

  const booked = step.name === 'booked'
  const start = step.name === 'start'
  const [opened] = useState(start)
  useEffect(() => { if (booked) void chunks.clinic().catch(() => {}) }, [booked]) // the next tap most likely goes there

  let body: ReactNode
  let actions: ReactNode = null
  switch (step.name) {
    case 'start':
      body = (
        <div role="group" aria-label="Suggestions" className="flex flex-wrap gap-2 lg:gap-3">
          <button type="button" disabled={!active} onClick={() => onSend(quick[0])} className="btn btn-primary btn-lg w-full lg:min-h-15 lg:w-96 lg:text-xl">{quick[0]}</button>
          <div className="flex flex-wrap gap-2 max-lg:contents lg:w-full lg:gap-3">
            {quick.slice(1).map((q) => <button key={q} type="button" dir="auto" lang={q.startsWith('9') ? 'aeb-Latn' : 'fr'} disabled={!active} onClick={() => onSend(q)} className="btn btn-secondary btn-sm type-dense max-lg:grow lg:text-base">{q}</button>)}
          </div>
        </div>
      )
      break
    case 'quick':
      body = chips(quick)
      break
    case 'emergency':
      body = <p className="text-text-muted max-lg:hidden lg:text-lg">{t.safetyFirst}</p>
      break
    case 'slots':
      body = <><SlotPicker key={key} service={step.card.service} slots={step.card.slots} lang={lang} active={active} busy={busy} tapped={tapped} onSend={onSend} />{quick.length > 0 && <div className="mt-3">{chips(quick)}</div>}</>
      break
    case 'name':
      body = (
        <>
          {step.slot && <BigTime time={step.slot.time} date={step.slot.day} />}
          <div className="mt-3 lg:mt-6 lg:max-w-md">
            {quick.map((q) => <button key={q} type="button" disabled={!active} onClick={() => onSend(q)} className="btn btn-primary btn-lg w-full"><bdi>{q}</bdi></button>)}
            <p className="mt-2 text-2xs text-text-muted lg:text-xs">{t.nameHelp}</p>
          </div>
        </>
      )
      break
    case 'confirm': {
      const { rows, action } = step.card
      const cancelling = action === 'cancel'
      body = (
        <div data-testid="confirm-card">
          <h2 className="text-base font-semibold lg:text-lg">{t.check}</h2>
          <BigTime {...split(rows.when)} old={rows.old_when} was={t.was} />
          <Facts rows={rows} lang={lang} />
          <p className="mt-2 text-2xs text-text-muted lg:text-xs">{t.consent}</p>
          <div className="mt-2 flex gap-2 lg:mt-5 lg:max-w-md">
            <button type="button" className={`btn flex-[2] ${cancelling ? 'btn-danger' : 'btn-primary'}`} disabled={!active} onClick={() => onSend(cancelling ? t.cancelIt : t.confirm, { type: 'confirm' })}>{cancelling ? t.cancelIt : t.confirm}</button>
            <button type="button" className="btn btn-secondary flex-1" disabled={!active} onClick={() => onSend(cancelling ? t.keep : t.change, { type: 'change' })}>{cancelling ? t.keep : t.change}</button>
          </div>
        </div>
      )
      break
    }
    case 'booked': {
      const { card } = step
      const { rows } = card
      const when = split(rows.when)
      body = (
        <div data-testid={`${card.type}-card`}>
          <div className="own flex min-h-18 items-center gap-4 rounded-(--radius-control) px-4 py-2">
            <bdi className="type-time text-5xl">{when.time}</bdi>
            <div className="min-w-0 leading-tight">
              <h2 className="flex items-center gap-1.5 font-semibold"><Check className="size-4 shrink-0" aria-hidden /> {card.type === 'booked' ? t.booked : t.moved}</h2>
              <p className="mt-0.5 text-lg leading-tight first-letter:uppercase">{when.date}</p>
            </div>
          </div>
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3"><span><bdi className="font-semibold">{rows.service}</bdi>, <bdi>{rows.practitioner}</bdi></span><bdi dir="ltr" className="text-2xs text-text-muted">{card.appointment_id}</bdi></p>
          {rows.old_when && <p className="text-xs text-text-muted">{t.was}: <s>{rows.old_when}</s></p>}
          <dl className="mt-4 grid max-w-2xl grid-cols-[auto_auto_1fr] gap-x-8 text-xs max-lg:hidden">
            {([[t.name, rows.name], [t.price, `${rows.price} TND`], [t.address, card.address]] as const).map(([label, value]) => value && <div key={label}><dt className="text-text-muted">{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
          </dl>
        </div>
      )
      actions = (
        <div className="flex flex-col gap-1 lg:flex-row lg:gap-3">
          <Link to={`/clinic?booking=${card.appointment_id}`} className="btn btn-primary">{t.dashboard} <ArrowRight className="size-5 rtl:rotate-180" strokeWidth={1.75} aria-hidden /></Link>
          <a className="btn btn-ghost btn-sm" href={`/api/appointments/${card.appointment_id}.ics`} download="appointment.ics"><CalendarPlus className="size-5" strokeWidth={1.75} aria-hidden /> {t.calendar}</a>
        </div>
      )
      break
    }
    case 'cancelled': {
      const when = split(step.card.rows.when)
      body = (
        <div data-testid="cancelled-card">
          <h2 className="font-semibold lg:text-lg">{t.cancelled}</h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-text-muted"><s className="type-time text-4xl"><bdi>{when.time}</bdi></s><s className="first-letter:uppercase">{when.date}</s></p>
          <p className="mb-4 mt-2"><bdi>{step.card.rows.service}</bdi>, <bdi>{step.card.rows.practitioner}</bdi></p>
          {chips(quick)}
        </div>
      )
    }
  }

  return (
    <section aria-label="Your next step" className="stage" data-start={start || undefined} data-moved={(opened && !start) || undefined} data-empty={step.name === 'emergency' || undefined} data-booked={booked || undefined}>
      <div key={key} className="panel-step" data-step={step.name} aria-busy={busy || undefined} {...attributes}>
        {body}
        {busy && step.name !== 'slots' && <LoaderCircle aria-hidden className="spinner absolute end-4 top-3 size-4 text-text-muted lg:end-8 lg:top-6" />}
      </div>
      {strip}
      {actions && <div key={`${key}-actions`} className="panel-step panel-actions" data-step="actions" {...attributes}>{actions}</div>}
    </section>
  )
}

/** The API sends the date and time as one phrase in the patient's language: the time is the part to show large. */
function split(when: string) {
  const time = /\d{1,2}:\d{2}/.exec(when)?.[0] ?? ''
  return { time, date: when.replace(time, '').replace(/\s*(?:,|à|at|على الساعة|الساعة|m3a)\s*$/, '').trim() }
}

function BigTime({ time, date, old, was }: { time: string; date: string; old?: string; was?: string }) {
  return (
    <div className="mt-1">
      {old && <p className="text-xs text-text-muted">{was}: <s>{old}</s></p>}
      <p className="flex flex-wrap items-baseline gap-x-3"><bdi className="type-time text-5xl lg:text-[4rem]">{time}</bdi><span className="text-lg first-letter:uppercase lg:text-xl">{date}</span></p>
    </div>
  )
}

function Facts({ rows, lang }: { rows: Rows; lang: keyof typeof labels }) {
  const t = labels[lang]
  return (
    <div className="mt-2 leading-5 lg:mt-4 lg:text-lg lg:leading-normal">
      <p><bdi className="font-semibold">{rows.service}</bdi>, <bdi>{rows.practitioner}</bdi></p>
      <p className="text-text-muted">{rows.minutes ? <><bdi>{rows.minutes} {t.min}</bdi>, </> : null}<bdi>{rows.price} TND</bdi></p>
      {(rows.name || rows.phone) && <p><bdi>{rows.name}</bdi>{rows.phone && <>, <bdi dir="ltr">{rows.phone}</bdi></>}</p>}
    </div>
  )
}
