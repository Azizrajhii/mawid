import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowUp, CalendarDays, Check, MessageSquare } from 'lucide-react'
import { CHANNELS, type ChannelId } from '../channels'
import scene from '../data/hero-scene.json'
import { longDate, minutes, time } from '../format'
import { flyHero, hasPlayed, markPlayed } from '../motion'

const ROWS = Array.from({ length: 6 }, (_, i) => 540 + i * 30) // 09:00 to 12:00, cut by the height of the window
const from = (start: number, end: number) => ({ '--s': start, '--e': end }) as CSSProperties
const picked = scene.slots.find((slot) => slot.picked)!
const own = scene.visits.find((visit) => visit.mine)!
const doctor = scene.practitioners.find((p) => p.id === own.practitioner_id)!
const caption = 'Example day, fictional clinic'

/** One window: a real conversation and the day it was booked into (see scripts/capture_hero.py). The markup is the finished picture; flyHero only replays how it came about. */
export function HeroScene() {
  const root = useRef<HTMLDivElement>(null)
  const [play] = useState(() => !hasPlayed('hero'))
  useLayoutEffect(() => {
    markPlayed('hero')
    if (play) return flyHero(root.current)
  }, [play])
  return (
    <div ref={root} role="img" className="scene app-window framed"
      aria-label={`Example: a patient asks by chat for an appointment (${scene.service}), picks ${picked.time}, and the visit appears in the agenda of ${doctor.name}. The clinic is fictional.`}>
      <div aria-hidden className="app-window-bar max-md:hidden">
        <p><MessageSquare strokeWidth={1.75} />Patient chat</p>
        <p><CalendarDays strokeWidth={1.75} /><span className="truncate">Clinic agenda, {longDate(scene.day)}</span><small className="max-lg:hidden">{caption}</small></p>
      </div>
      <div aria-hidden className="scene-body">
        <div className="scene-chat">
          <p className="scene-clinic"><b>Clinique Dentaire Nour El Ain</b><span>Fictional clinic</span></p>
          <p className="scene-greeting bubble bubble-agent">Hello! I can book, move or cancel an appointment, and answer questions about the clinic.</p>
          <p className="scene-msg bubble bubble-patient">{scene.message}</p>
          <p className="bubble bubble-agent max-md:hidden">{scene.reply}</p>
          <div className="scene-slots">
            {scene.slots.map((slot) => (
              <div key={slot.time} className="scene-slot time-cell">
                <span className="scene-time type-time">{slot.time}</span>
                {slot.picked && <span className="scene-slot-on time-cell" data-picked=""><span className="scene-time type-time">{slot.time}</span><Check className="mark size-4" strokeWidth={2.5} /></span>}
              </div>
            ))}
          </div>
          <div className="scene-composer"><span>Ask for an appointment…</span><span className="scene-send"><ArrowUp className="size-5" strokeWidth={1.75} /></span></div>
        </div>
        <p className="app-window-bar md:hidden">Agenda, {doctor.name}</p>
        <div className="scene-agenda">
          <div className="scene-head">
            {scene.practitioners.map((p) => <div key={p.id} data-doctor={p.id}><p className="truncate font-semibold">{p.name}</p><p className="truncate text-2xs text-text-muted">{p.role}</p></div>)}
          </div>
          <div className="scene-grid">
            {ROWS.map((row) => <div key={row} className="scene-row" style={from(row, row + 30)}><span className="type-axis">{time(row)}</span></div>)}
            <div className="scene-cols">
              {scene.practitioners.map((p) => (
                <div key={p.id} data-doctor={p.id} className="scene-col">
                  {minutes(p.windows[0][0]) > 540 && <div className="scene-item off-hours" style={from(540, minutes(p.windows[0][0]))}><span className="type-dense block px-2.5 py-2 text-2xs text-text-muted">Starts at {p.windows[0][0]}</span></div>}
                  {scene.visits.filter((v) => v.practitioner_id === p.id && minutes(v.start) < 720).map((v) => {
                    const { Icon } = CHANNELS[v.channel as ChannelId]
                    return (
                      <div key={v.start} data-channel={v.channel} data-mine={v.mine || undefined} style={from(minutes(v.start), minutes(v.end))} className={`scene-item visit ${v.mine ? 'scene-block' : minutes(v.start) >= 660 ? 'scene-last' : ''}`}>
                        <div className="scene-label type-dense">
                          <p className="flex items-baseline gap-2"><span className="scene-time type-time">{v.start}</span>{v.mine ? <b className="scene-yours">Your booking</b> : <Icon className="ms-auto size-4 shrink-0 self-center" strokeWidth={1.75} />}</p>
                          <p className="scene-service">{v.service}</p>
                          {!v.mine && <p className="scene-name">{v.patient}</p>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p aria-hidden className="px-3 py-1.5 text-2xs text-text-muted lg:hidden">{caption}</p>
    </div>
  )
}
