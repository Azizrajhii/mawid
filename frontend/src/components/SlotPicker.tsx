import { useState } from 'react'
import { Check, LoaderCircle } from 'lucide-react'
import type { Action, Lang, SlotOption } from '../api'
import { localDate } from '../format'
import { dateLocale, labels } from '../i18n'
import { slotDate } from '../panelState'

interface Props { service: string; slots: SlotOption[]; lang: Lang; active: boolean; tapped?: string; onSend: (text: string, action?: Action) => void }

/** Only the times the agent offered. Phones: day chips and one day at a time (CSS only). From 1024: every day side by side. */
export function SlotPicker({ service, slots, lang, active, tapped, onSend }: Props) {
  const t = labels[lang]
  const days = [...new Set(slots.map((s) => slotDate(s.id)))].sort()
  const people = new Set(slots.map((s) => s.practitioner))
  const [chosen, setChosen] = useState(days[0])
  const of = (day: string) => slots.filter((s) => slotDate(s.id) === day).sort((a, b) => a.time.localeCompare(b.time) || a.practitioner.localeCompare(b.practitioner))
  const chip = (day: string, options: Intl.DateTimeFormatOptions) => localDate(day, dateLocale[lang], options)

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold leading-5 max-lg:truncate lg:text-2xl lg:leading-tight">
          <bdi>{service}</bdi>{people.size === 1 && <span className="font-normal text-text-muted max-lg:before:content-[',_'] lg:mt-0.5 lg:block lg:text-lg"><bdi>{slots[0].practitioner}</bdi></span>}
        </h2>
        <p className="shrink-0 text-2xs text-text-muted lg:text-end lg:text-xs"><span className="max-lg:sr-only">{t.suggested}<br /></span>{t.tunisTime}</p>
      </div>
      {days.length > 1 && (
        <div role="group" aria-label={t.dayGroup} className="mt-2 grid auto-cols-fr grid-flow-col gap-1.5 lg:hidden">
          {days.map((day) => (
            <button key={day} type="button" className="day-chip h-14" disabled={!active} aria-pressed={day === chosen} aria-label={of(day)[0].day} onClick={() => setChosen(day)}>
              <span className="max-w-full truncate px-0.5">{chip(day, { weekday: 'short' })}</span><span className="type-time text-xl">{chip(day, { day: 'numeric' })}</span>
            </button>
          ))}
        </div>
      )}
      <div data-testid="slots" className={`mt-2 grid gap-x-4 gap-y-6 lg:mt-6 ${days.length > 1 ? 'lg:grid-cols-[repeat(auto-fit,minmax(8.125rem,1fr))]' : ''}`}>
        {days.map((day) => {
          const own = of(day)
          return (
            <div key={day} role="group" aria-label={own[0].day} className={day === chosen ? '' : 'max-lg:hidden'}>
              <p className={`text-base font-semibold first-letter:uppercase ${days.length > 1 ? 'max-lg:hidden' : 'max-lg:mb-1'} lg:mb-2`}>{own[0].day}</p>
              <div className={`grid gap-2 ${own.length > 1 ? 'max-lg:grid-cols-2' : ''} ${days.length === 1 ? 'lg:grid-cols-3' : ''}`}>
                {own.map((s) => {
                  const picked = s.id === tapped
                  return (
                    <button key={s.id} type="button" className={`time-cell ${own.length > 2 ? 'max-lg:!min-h-16' : ''}`} disabled={!active} data-picked={picked ? '' : undefined} aria-busy={picked || undefined}
                      aria-label={`${s.time}, ${s.day}, ${s.practitioner}`} onClick={() => onSend(`${s.day}, ${s.time}`, { type: 'pick', slot_id: s.id })}>
                      <bdi className="type-time text-3xl lg:text-4xl">{s.time}</bdi>
                      {people.size > 1 && <span className="type-dense max-w-full truncate text-2xs">{s.practitioner}</span>}
                      <span aria-hidden className="mark">{picked && (active ? <Check className="size-4" /> : <LoaderCircle className="spinner size-4" />)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-2xs leading-4 text-text-muted lg:mt-5 lg:text-xs">{t.consent} {t.otherDay}</p>
    </>
  )
}
