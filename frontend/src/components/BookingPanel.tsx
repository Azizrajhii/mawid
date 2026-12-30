import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarPlus, Check, HeartPulse, LoaderCircle } from 'lucide-react'
import type { Action, Rows } from '../api'
import { chunks } from '../chunks'
import { htmlLang, labels } from '../i18n'
import type { Panel } from '../panelState'
import { SlotPicker } from './SlotPicker'

interface Props {
  panel: Panel
  /** The day strip: one element, between the booked date and its buttons on phones, below everything on desktop. */
  strip: ReactNode
  /** From the first complete answer on. Only this changes the layout of the desktop column, once. */
  working: boolean
  onSend: (text: string, action?: Action) => void
}

/** The conversation holds the words; this panel holds the one next step, always in the same place. */
export function BookingPanel({ panel, strip, working, onSend }: Props) {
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
  const [opened] = useState(working)
  useEffect(() => { if (booked) void chunks.clinic().catch(() => {}) }, [booked]) // the next tap most likely goes there

  let body: ReactNode
  let actions: ReactNode = null
  switch (step.name) {
    case 'start':
      body = (
        <div role="group" aria-label="Suggestions" className="flex flex-wrap gap-2 lg:gap-3">
          <button type="button" disabled={!active} onClick={() => onSend(quick[0])} className={`btn btn-primary btn-lg w-full lg:text-xl ${working ? 'lg:min-h-18' : 'lg:min-h-15'}`}>{quick[0]}</button>
          <div className="flex flex-wrap gap-2 max-lg:contents lg:w-full lg:gap-3">
            {quick.slice(1).map((q) => <button key={q} type="button" dir="auto" lang={q.startsWith('9') ? 'aeb-Latn' : 'fr'} disabled={!active} onClick={() => onSend(q)} className="btn btn-secondary btn-sm type-dense grow lg:text-base">{q}</button>)}
          </div>
        </div>
      )
      break
    case 'quick':
      body = chips(quick)
      break
    case 'emergency':
      body = <><p aria-hidden className="type-time flex items-center gap-6 text-[12rem] leading-[0.8] max-lg:hidden"><HeartPulse className="size-18 shrink-0" strokeWidth={1.75} />190</p><p className="mt-3 text-xl font-semibold max-lg:hidden">{t.safetyFirst}</p></>
      break
    case 'slots':
      body = <><SlotPicker key={key} service={step.card.service} slots={step.card.slots} lang={lang} active={active} busy={busy} tapped={tapped} onSend={onSend} />{quick.length > 0 && <div className="max-lg:mt-3">{chips(quick)}</div>}</>
      break
    case 'name':
      body = (
        <>
          {step.slot && <BigTime time={step.slot.time} date={step.slot.day} />}
          {step.slot && <p className="text-lg max-lg:hidden"><bdi className="font-semibold">{step.slot.practitioner}</bdi></p>}
          <div className="max-lg:mt-3">
            {quick.map((q) => <button key={q} type="button" disabled={!active} onClick={() => onSend(q)} className="btn btn-primary btn-lg w-full"><bdi>{q}</bdi></button>)}
            <p className="mt-2 text-2xs text-text-muted">{t.nameHelp}</p>
          </div>
        </>
      )
      break
    case 'confirm': {
      const { rows, action } = step.card
      const cancelling = action === 'cancel'
      body = (
        <div data-testid="confirm-card" className="step-rows">
          <h2 className="text-base font-semibold lg:text-xl lg:leading-6">{t.check}</h2>
          <BigTime {...split(rows.when)} old={rows.old_when} was={t.was} />
          <Facts rows={rows} lang={lang} />
          <p className="mt-2 text-2xs leading-4 text-text-muted lg:mt-0">{t.consent}</p>
          <div className="mt-2 flex gap-2 lg:mt-0 lg:gap-3">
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
        <div data-testid={`${card.type}-card`} className="step-rows">
          <div className="own flex min-h-18 items-center gap-4 rounded-(--radius-control) px-4 py-2 lg:min-h-21 lg:gap-5 lg:px-5">
            <bdi className="type-time text-5xl lg:text-[4rem]">{when.time}</bdi>
            <div className="min-w-0 leading-tight">
              <h2 className="flex items-center gap-1.5 font-semibold lg:text-xl"><Check className="size-4 shrink-0 lg:size-5" strokeWidth={2.5} aria-hidden /> {card.type === 'booked' ? t.booked : t.moved}</h2>
              <p className="mt-0.5 text-lg leading-tight first-letter:uppercase">{when.date}</p>
            </div>
          </div>
          <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 lg:mt-0 lg:text-lg lg:leading-snug"><span><bdi className="font-semibold">{rows.service}</bdi>, <bdi>{rows.practitioner}</bdi></span><bdi dir="ltr" className="text-2xs text-text-muted">{card.appointment_id}</bdi></p>
          {rows.old_when && <p className="text-xs text-text-muted">{t.was}: <s>{rows.old_when}</s></p>}
          <dl className="grid grid-cols-[1fr_1fr_2fr] gap-x-4 max-lg:hidden">
            {([[t.name, rows.name], [t.price, `${rows.price} TND`], [t.address, card.address]] as const).map(([label, value]) => value && <div key={label}><dt className="text-2xs text-text-muted">{label}</dt><dd className="font-semibold"><bdi>{value}</bdi></dd></div>)}
          </dl>
        </div>
      )
      actions = (
        <div className="flex flex-col gap-1 lg:flex-row lg:gap-3">
          <Link to={`/clinic?booking=${card.appointment_id}`} className="btn btn-primary lg:flex-1">{t.dashboard} <ArrowRight className="size-5 rtl:rotate-180" strokeWidth={1.75} aria-hidden /></Link>
          <a className="btn btn-ghost btn-sm lg:min-h-12 lg:shadow-[inset_0_0_0_1px_var(--color-border-strong)]" href={`/api/appointments/${card.appointment_id}.ics`} download="appointment.ics"><CalendarPlus className="size-5" strokeWidth={1.75} aria-hidden /> {t.calendar}</a>
        </div>
      )
      break
    }
    case 'cancelled': {
      const when = split(step.card.rows.when)
      body = (
        <div data-testid="cancelled-card" className="step-rows">
          <h2 className="font-semibold lg:text-xl">{t.cancelled}</h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-text-muted lg:mt-0 lg:text-xl"><s className="type-time text-4xl lg:text-[4rem]"><bdi>{when.time}</bdi></s><s className="first-letter:uppercase">{when.date}</s></p>
          <p className="mb-4 mt-2 lg:my-0 lg:text-lg"><bdi>{step.card.rows.service}</bdi>, <bdi>{step.card.rows.practitioner}</bdi></p>
          {chips(quick)}
        </div>
      )
    }
  }

  return (
    <section aria-label="Your next step" className="stage" data-layout={working ? 'working' : 'start'} data-moved={(working && !opened) || undefined} data-empty={step.name === 'emergency' || undefined} data-booked={booked || undefined}>
      <div className="step-card">
        <div key={key} className="panel-step" data-step={step.name} aria-busy={busy || undefined} {...attributes}>
          {body}
          {busy && step.name !== 'slots' && <LoaderCircle aria-hidden className="spinner absolute end-4 top-3 size-4 text-text-muted lg:end-5 lg:top-5" />}
        </div>
        {actions && <div key={`${key}-actions`} className="panel-step panel-actions" data-step="actions" {...attributes}>{actions}</div>}
      </div>
      {strip}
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
    <div className={`mt-1 lg:mt-0 lg:flex lg:flex-row-reverse lg:items-baseline lg:gap-4 ${old ? 'lg:justify-between' : 'lg:justify-end'}`}>
      {old && <p className="text-xs text-text-muted">{was}: <s>{old}</s></p>}
      <p className="flex flex-wrap items-baseline gap-x-3"><bdi className="type-time text-5xl lg:text-[4rem]">{time}</bdi><span className="text-lg first-letter:uppercase lg:text-xl">{date}</span></p>
    </div>
  )
}

function Facts({ rows, lang }: { rows: Rows; lang: keyof typeof labels }) {
  const t = labels[lang]
  return (
    <div className="mt-2 leading-5 lg:mt-0 lg:text-lg lg:leading-snug">
      <p><bdi className="font-semibold">{rows.service}</bdi>, <bdi>{rows.practitioner}</bdi></p>
      <p className="text-text-muted">{rows.minutes ? <><bdi>{rows.minutes} {t.min}</bdi>, </> : null}<bdi>{rows.price} TND</bdi></p>
      {(rows.name || rows.phone) && <p><bdi>{rows.name}</bdi>{rows.phone && <>, <bdi dir="ltr">{rows.phone}</bdi></>}</p>}
    </div>
  )
}
