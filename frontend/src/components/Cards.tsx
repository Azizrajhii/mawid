import type { ReactNode } from 'react'
import { ArrowRight, CalendarDays, CalendarPlus, Check, Clock3, LayoutDashboard, ShieldCheck, Stethoscope, X } from 'lucide-react'
import type { Action, Card, Lang, Rows, SlotOption } from '../api'
import { dateLocale, labels } from '../i18n'
import { Doctor } from './Doctor'

const box = 'w-full rounded-[13px] border border-line bg-surface p-3.5 shadow-[0_7px_22px_rgb(18_51_47/0.05)]'

interface Props { card: Card; lang: Lang; active: boolean; onSend: (text: string, action?: Action) => void; onShowAgenda: () => void }

export function CardView({ card, lang, active, onSend, onShowAgenda }: Props) {
  const t = labels[lang]
  switch (card.type) {
    case 'slots':
      return <Slots service={card.service} slots={card.slots} lang={lang} active={active} onSend={onSend} />
    case 'services':
      return (
        <ul className={`${box} divide-y divide-line py-1`}>
          {card.services.map((s) => (
            <li key={s.id}>
              <button disabled={!active} onClick={() => onSend(s.name)} className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-start text-sm enabled:hover:text-accent-text">
                <span>
                  <span className="block font-semibold leading-snug">{s.name}</span>
                  <span className="text-xs text-muted">{s.minutes} {t.min}</span>
                </span>
                <bdi className="shrink-0 font-bold tabular-nums text-accent-text">{s.price} TND</bdi>
              </button>
            </li>
          ))}
        </ul>
      )
    case 'appointments':
      return (
        <ul className="grid w-full gap-2">
          {card.appointments.map((a) => (
            <li key={a.id} className={box}><Service rows={a} lang={lang} /><Details rows={a} lang={lang} /></li>
          ))}
        </ul>
      )
    case 'confirm': {
      const cancelling = card.action === 'cancel'
      return (
        <div className={box} data-testid="confirm-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="eyebrow flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden /> {t.summary}</span>
            <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn-ink">{t.waiting}</span>
          </div>
          <h3 className="title mb-3 mt-2.5 text-lg">{t.check}</h3>
          <Service rows={card.rows} lang={lang} />
          <Details rows={card.rows} lang={lang} />
          <Note>{t.consent}</Note>
          <div className="mt-3 flex gap-2">
            <button className="btn" disabled={!active} onClick={() => onSend(cancelling ? t.keep : t.change, { type: 'change' })}>{cancelling ? t.keep : t.change}</button>
            <button className={`btn flex-1 ${cancelling ? 'btn-danger' : 'btn-primary'}`} disabled={!active} onClick={() => onSend(cancelling ? t.cancelIt : t.confirm, { type: 'confirm' })}>
              {!cancelling && <Check className="size-4" aria-hidden />} {cancelling ? t.cancelIt : t.confirm}
            </button>
          </div>
        </div>
      )
    }
    default: {
      const off = card.type === 'cancelled'
      const date = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(dateLocale[lang], { timeZone: 'UTC', ...options }).format(new Date(`${card.date}T12:00:00Z`))
      return (
        <div className={`${box} ${off ? '' : 'border-accent-line'}`} data-testid={`${card.type}-card`}>
          <div className="flex items-center gap-2.5">
            <span className={`grid size-9 shrink-0 place-items-center rounded-full ${off ? 'bg-danger-soft text-danger-ink' : 'bg-mint-soft text-mint-ink'}`}>{off ? <X className="size-5" aria-hidden /> : <Check className="size-5" aria-hidden />}</span>
            <div>
              <h3 className="title text-lg leading-tight">{off ? t.cancelled : card.type === 'booked' ? t.booked : t.moved}</h3>
              <p dir="ltr" className="font-mono text-xs text-muted rtl:text-end">{card.appointment_id}</p>
            </div>
          </div>
          <div className="mt-3.5 flex items-center gap-3 rounded-[10px] border border-line bg-surface-2 p-2.5">
            <div aria-hidden className={`grid min-w-13 shrink-0 place-items-center rounded-lg px-1.5 py-1.5 text-xs font-semibold uppercase leading-none ${off ? 'bg-danger-soft text-danger-ink' : 'bg-accent text-on-accent'}`}>
              {date({ month: 'short' })}<strong className="font-display text-xl font-extrabold leading-tight">{date({ day: 'numeric' })}</strong>{date({ weekday: 'short' })}
            </div>
            <div className="min-w-0 text-sm">
              <p className={`font-bold leading-snug first-letter:uppercase ${off ? 'line-through' : ''}`}>{card.rows.when}</p>
              <p className="mt-0.5 text-muted">{card.rows.practitioner} · {card.rows.service}</p>
            </div>
          </div>
          <Details rows={card.rows} lang={lang} address={off ? undefined : card.address} short />
          {!off && (
            <div className="grid gap-2">
              <a className="btn border-accent-line bg-accent-soft text-accent-text" href={`/api/appointments/${card.appointment_id}.ics`} download="appointment.ics"><CalendarPlus className="size-4" aria-hidden /> {t.calendar}</a>
              <button className="btn lg:hidden" onClick={onShowAgenda}><LayoutDashboard className="size-4" aria-hidden /> {t.dashboard}</button>
            </div>
          )}
        </div>
      )
    }
  }
}

function Note({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-1.5 border-t border-line pt-2.5 text-xs text-muted"><ShieldCheck className="size-3.5 shrink-0" aria-hidden /> {children}</p>
}

function Service({ rows, lang }: { rows: Rows; lang: Lang }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-line pb-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent-text"><Stethoscope className="size-[1.125rem]" /></span>
      <div className="text-sm">
        <p className="font-bold leading-snug">{rows.service}</p>
        <p className="text-xs text-muted">{rows.practitioner}{rows.minutes ? ` · ${rows.minutes} ${labels[lang].min}` : ''}</p>
      </div>
    </div>
  )
}

/** `short` leaves out the date, for cards that already show it. */
function Details({ rows, lang, address, short }: { rows: Rows; lang: Lang; address?: string; short?: boolean }) {
  const t = labels[lang]
  const lines: [string, ReactNode, boolean?][] = []
  if (!short) lines.push([t.when, <span key="when" className="block first-letter:uppercase">{rows.when}</span>, true])
  if (rows.old_when) lines.push([t.was, <s key="old">{rows.old_when}</s>, true])
  if (rows.name) lines.push([t.name, <bdi key="name">{rows.name}</bdi>])
  if (rows.phone) lines.push([t.phone, <bdi key="phone" dir="ltr" className="tabular-nums">{rows.phone}</bdi>])
  lines.push([t.price, <bdi key="price" className="text-accent-text">{rows.price} TND</bdi>])
  if (address) lines.push([t.address, <bdi key="address">{address}</bdi>, true])
  return (
    <dl className="grid grid-cols-2 gap-x-2.5 gap-y-2.5 py-3 text-sm">
      {lines.map(([label, value, wide]) => (
        <div key={label} className={wide ? 'col-span-2' : 'min-w-0'}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="break-words font-semibold leading-snug">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Slots({ service, slots, lang, active, onSend }: { service: string; slots: SlotOption[]; lang: Lang; active: boolean; onSend: Props['onSend'] }) {
  return (
    <div className={`${box} grid gap-4`} data-testid="slots">
      {[...new Set(slots.map((s) => s.practitioner))].map((practitioner) => {
        const own = slots.filter((s) => s.practitioner === practitioner)
        return (
          <div key={practitioner} role="group" aria-label={practitioner}>
            <div className="flex items-center gap-2.5 text-sm">
              <Doctor name={practitioner} />
              <div>
                <p className="font-bold leading-snug">{practitioner}</p>
                <p className="text-xs text-muted">{service}</p>
              </div>
            </div>
            {[...new Set(own.map((s) => s.day))].map((day) => (
              <fieldset key={day} disabled={!active} className="mt-3">
                <legend className="mb-1.5 text-xs font-semibold text-muted first-letter:uppercase">{day}</legend>
                <div className="flex flex-wrap gap-2">
                  {own.filter((s) => s.day === day).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => onSend(`${day}, ${s.time}`, { type: 'pick', slot_id: s.id })}
                      className="flex min-h-11 items-center gap-2 rounded-[9px] border border-accent-line bg-accent-soft px-3 font-mono text-sm font-medium text-accent-text transition-colors enabled:hover:border-accent enabled:hover:bg-accent enabled:hover:text-on-accent disabled:border-line disabled:bg-surface-2 disabled:text-muted"
                    >
                      <Clock3 className="size-3.5" aria-hidden />{s.time}<ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden />
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )
      })}
      <Note>{labels[lang].consent}</Note>
    </div>
  )
}
