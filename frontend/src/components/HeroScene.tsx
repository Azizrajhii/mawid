import { useEffect, useState, type CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { CHANNELS, type ChannelId } from '../channels'
import scene from '../data/hero-scene.json'
import { minutes, time } from '../format'
import { hasPlayed, markPlayed } from '../motion'

const ROWS = Array.from({ length: 8 }, (_, i) => 540 + i * 30) // 09:00 to 13:00, cut by the height of the screen
const from = (start: number, end: number) => ({ '--s': start, '--e': end }) as CSSProperties
const picked = scene.slots.find((slot) => slot.picked)!
const own = scene.visits.find((visit) => visit.mine)!
const doctor = scene.practitioners.find((p) => p.id === own.practitioner_id)!
/** The chat card lies over this part of the first column: a block there shows its colour, not half a sentence. */
const underCard = (visit: { practitioner_id: string; start: string }) => (visit.practitioner_id !== doctor.id || minutes(visit.start) < 600 ? '' : minutes(visit.start) < 690 ? 'scene-under' : 'scene-tail')

/** A real conversation and the day it was booked into (see scripts/capture_hero.py). The finished picture is the default; motion only replays it. */
export function HeroScene() {
  const [play] = useState(() => !hasPlayed('hero'))
  useEffect(() => markPlayed('hero'), [])
  return (
    <div role="img" className="scene" data-play={play || undefined}
      aria-label={`Example: a patient asks by chat for an appointment (${scene.service}), picks ${picked.time}, and the visit appears in the agenda of ${doctor.name}.`}>
      <div aria-hidden className="scene-chat">
        <p className="scene-msg bubble bubble-patient">{scene.message}</p>
        <p className="bubble bubble-agent max-md:hidden">{scene.reply}</p>
        <div className="scene-slots">
          {scene.slots.map((slot) => (
            <div key={slot.time} className="scene-slot time-cell">
              <span className="type-time text-3xl">{slot.time}</span>
              {slot.picked && <span className="scene-slot-on time-cell" data-picked=""><span className="type-time text-3xl">{slot.time}</span><Check className="mark size-4" strokeWidth={2.5} /></span>}
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="scene-board">
        <div className="scene-head">
          {scene.practitioners.map((p) => <div key={p.id} className={`type-dense ${p.id === doctor.id ? '' : 'max-md:hidden'}`}><p className="font-semibold">{p.name}</p><p className="scene-role">{p.role}</p></div>)}
        </div>
        <div className="scene-grid">
          {ROWS.map((row) => <div key={row} className="scene-row" style={from(row, row + 30)}><span className="type-axis">{time(row)}</span></div>)}
          <div className="scene-cols">
            {scene.practitioners.map((p) => (
              <div key={p.id} className={`scene-col ${p.id === doctor.id ? '' : 'max-md:hidden'}`}>
                {minutes(p.windows[0][0]) > 540 && <div className="scene-item off-hours" style={from(540, minutes(p.windows[0][0]))}><span className="type-dense block p-2 text-2xs">Starts at {p.windows[0][0]}</span></div>}
                {scene.visits.filter((v) => v.practitioner_id === p.id && minutes(v.start) < 750).map((v) => {
                  const { Icon } = CHANNELS[v.channel as ChannelId]
                  return (
                    <div key={v.start} data-channel={v.channel} data-mine={v.mine || undefined} style={from(minutes(v.start), minutes(v.end))} className={`scene-item visit type-dense ${v.mine ? 'scene-block' : ''} ${underCard(v)}`}>
                      <p className="truncate"><b className="scene-time">{v.start}</b> {v.mine ? 'Your booking' : v.patient}</p>
                      <p className="truncate">{v.service}</p>
                      {!v.mine && <Icon className="absolute end-2 top-2 size-4 max-md:hidden" strokeWidth={1.75} />}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
