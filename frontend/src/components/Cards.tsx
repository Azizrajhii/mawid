import type { ReactNode } from 'react'
import { CalendarPlus, CheckCircle2, LayoutDashboard, XCircle } from 'lucide-react'
import type { Action, Card, Lang, Rows, SlotOption } from '../api'
import { labels } from '../i18n'

const box = 'w-full rounded-2xl border border-line bg-surface p-3.5 text-[0.9375rem]'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60'
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-4 font-semibold transition-colors hover:bg-surface-3 disabled:opacity-60'

interface Props { card: Card; lang: Lang; active: boolean; onSend: (text: string, action?: Action) => void; onShowAgenda: () => void }

export function CardView({ card, lang, active, onSend, onShowAgenda }: Props) {
  const t = labels[lang]
  switch (card.type) {
    case 'slots':
      return <Slots slots={card.slots} active={active} onSend={onSend} />
    case 'services':
      return (
        <ul className={`${box} divide-y divide-line py-1`}>
          {card.services.map((s) => (
            <li key={s.id}>
              <button disabled={!active} onClick={() => onSend(s.name)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg py-1.5 text-start enabled:hover:text-accent-text">
                <span>
                  <span className="block font-medium leading-snug">{s.name}</span>
                  <span className="text-sm text-muted">{s.minutes} {t.min}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{s.price} TND</span>
              </button>
            </li>
          ))}
        </ul>
      )
    case 'appointments':
      return (
        <ul className="grid w-full gap-2">
          {card.appointments.map((a) => (
            <li key={a.id} className={box}><Summary rows={a} lang={lang} /></li>
          ))}
        </ul>
      )
    case 'confirm': {
      const cancelling = card.action === 'cancel'
      return (
        <div className={box} data-testid="confirm-card">
          <Summary rows={card.rows} lang={lang} />
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button className={primary} disabled={!active} onClick={() => onSend(cancelling ? t.cancelIt : t.confirm, { type: 'confirm' })}>{cancelling ? t.cancelIt : t.confirm}</button>
            <button className={secondary} disabled={!active} onClick={() => onSend(cancelling ? t.keep : t.change, { type: 'change' })}>{cancelling ? t.keep : t.change}</button>
          </div>
        </div>
      )
    }
    default: {
      const off = card.type === 'cancelled'
      const Icon = off ? XCircle : CheckCircle2
      return (
        <div className={`${box} ${off ? '' : 'border-accent'}`} data-testid={`${card.type}-card`}>
          <p className="mb-2.5 flex items-center gap-2 font-semibold text-accent-text">
            <Icon className="size-5" aria-hidden /> {off ? t.cancelled : card.type === 'booked' ? t.booked : t.moved}
          </p>
          <Summary rows={card.rows} lang={lang} address={off ? undefined : card.address} />
          {!off && (
            <div className="mt-3.5 grid gap-2">
              <a className={primary} href={`/api/appointments/${card.appointment_id}.ics`} download="appointment.ics"><CalendarPlus className="size-[1.125rem]" aria-hidden /> {t.calendar}</a>
              <button className={`${secondary} lg:hidden`} onClick={onShowAgenda}><LayoutDashboard className="size-[1.125rem]" aria-hidden /> {t.dashboard}</button>
            </div>
          )}
        </div>
      )
    }
  }
}

function Summary({ rows, lang, address }: { rows: Rows; lang: Lang; address?: string }) {
  const t = labels[lang]
  const lines: [string, ReactNode][] = [[t.with, rows.practitioner]]
  if (rows.old_when) lines.push([t.was, <s key="old">{rows.old_when}</s>])
  if (rows.name) lines.push([t.name, <bdi key="name">{rows.name}</bdi>])
  if (rows.phone) lines.push([t.phone, <bdi key="phone" dir="ltr">{rows.phone}</bdi>])
  if (rows.minutes) lines.push([t.duration, `${rows.minutes} ${t.min}`])
  lines.push([t.price, `${rows.price} TND`])
  if (address) lines.push([t.address, address])
  return (
    <>
      <p className="font-semibold leading-snug">{rows.service}</p>
      <p className="mb-2 font-medium text-accent-text first-letter:uppercase">{rows.when}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {lines.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-end">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Slots({ slots, active, onSend }: { slots: SlotOption[]; active: boolean; onSend: Props['onSend'] }) {
  const days = [...new Set(slots.map((s) => s.day))]
  const several = new Set(slots.map((s) => s.practitioner)).size > 1
  return (
    <div className="grid w-full gap-3" data-testid="slots">
      {days.map((day) => (
        <fieldset key={day} disabled={!active}>
          <legend className="mb-1.5 text-sm font-medium text-muted first-letter:uppercase">{day}{!several && ` · ${slots[0].practitioner}`}</legend>
          <div className="flex flex-wrap gap-2">
            {slots.filter((s) => s.day === day).map((s) => (
              <button
                key={s.id}
                onClick={() => onSend(`${day}, ${s.time}`, { type: 'pick', slot_id: s.id })}
                className="min-h-11 rounded-xl border border-accent bg-surface px-4 font-semibold tabular-nums text-accent-text transition-colors enabled:hover:bg-accent enabled:hover:text-on-accent disabled:border-line-strong disabled:text-muted"
              >
                {s.time}
                {several && <span className="block pb-1 text-xs font-normal">{s.practitioner}</span>}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
