import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Action, Lang, SlotOption } from '../api'
import { localDate, shortName } from '../format'
import { dateLocale, labels } from '../i18n'
import { slotDate } from '../panelState'

interface Props { service: string; slots: SlotOption[]; lang: Lang; active: boolean; busy: boolean; tapped?: string; onSend: (text: string, action?: Action) => void }

/** Only the times the agent offered. Phones: day chips and one day at a time (CSS only). From 1024: every day side by side. */
export function SlotPicker({ service, slots, lang, active, busy, tapped, onSend }: Props) {
  const t = labels[lang]
  const days = [...new Set(slots.map((s) => slotDate(s.id)))].sort()
  const people = new Set(slots.map((s) => s.practitioner))
  const [chosen, setChosen] = useState(days[0])
  const of = (day: string) => slots.filter((s) => slotDate(s.id) === day).sort((a, b) => a.time.localeCompare(b.time) || a.practitioner.localeCompare(b.practitioner))
  // More times than two rows hold: the wrappers dissolve from 1024 (demo.css), so no display utility may apply to them there.
  const flat = days.length > 3 || days.some((d) => of(d).length > 2)
  const single = days.length === 1 ? slots.length < 3 : days.every((d) => of(d).length === 1) // one row: taller cells instead of an empty card
  const chip = (day: string, options: Intl.DateTimeFormatOptions) => localDate(day, dateLocale[lang], options)

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold leading-5 max-lg:truncate lg:text-xl lg:leading-tight">
          <bdi>{service}</bdi>{people.size === 1 && <span className="font-normal text-text-muted max-lg:before:content-[',_'] lg:ms-3 lg:text-lg"><bdi>{slots[0].practitioner}</bdi></span>}
        </h2>
        <p className="flex shrink-0 gap-x-3 text-2xs text-text-muted"><span className="max-lg:sr-only">{t.suggested}</span><span>{t.tunisTime}</span></p>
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
      <div data-testid="slots" data-flat={flat || undefined} className={`max-lg:mt-2 ${flat ? '' : 'lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-x-4'}`}>
        {days.map((day) => {
          const own = of(day)
          return (
            <div key={day} role="group" aria-label={own[0].day} className={`slot-day ${day === chosen ? '' : 'max-lg:hidden'}`}>
              <p className={`slot-title text-base font-semibold first-letter:uppercase ${days.length > 1 ? 'max-lg:hidden' : 'max-lg:mb-1'} lg:mb-1.5 lg:truncate lg:leading-5`}>{own[0].day}</p>
              <div className={`slot-cells ${flat ? 'max-lg:grid' : 'grid'} gap-2 ${own.length > 1 ? 'max-lg:grid-cols-2' : ''} ${days.length === 1 ? 'lg:grid-cols-2' : ''}`}>
                {own.map((s) => {
                  const picked = s.id === tapped
                  return (
                    <button key={s.id} type="button" className={`time-cell lg:!gap-0.5 ${flat ? 'lg:!min-h-19' : single ? 'lg:!min-h-29 lg:justify-center lg:!px-4' : 'lg:!min-h-17'} ${people.size > 1 ? 'lg:!py-1.5' : ''} ${own.length > 2 ? 'max-lg:!min-h-16' : ''}`} disabled={!active} data-picked={picked ? '' : undefined} aria-busy={(picked && busy) || undefined}
                      aria-label={`${s.time}, ${s.day}, ${s.practitioner}`} onClick={() => onSend(`${s.day}, ${s.time}`, { type: 'pick', slot_id: s.id })}>
                      <span aria-hidden className="cell-day type-dense max-w-full truncate pe-5 text-2xs font-semibold">{chip(day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <bdi className={`type-time text-3xl ${single ? 'lg:text-[4rem]' : 'lg:text-4xl'}`}>{s.time}</bdi>
                      {people.size > 1 && <span className="cell-person type-dense max-w-full truncate text-2xs">{flat ? shortName(s.practitioner) : s.practitioner}</span>}
                      <span aria-hidden className="mark">{picked && busy && <LoaderCircle className="spinner size-4" />}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-2xs leading-4 text-text-muted lg:mt-0">{t.consent} {t.otherDay}</p>
    </>
  )
}
