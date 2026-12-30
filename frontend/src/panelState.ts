import type { Card, SlotOption } from './api'
import type { ChatMessage } from './chatStore'

export const STARTERS = ['Book a teeth cleaning', 'Prendre RDV', 'Tarifs', 'Horaires', 'Annuler mon RDV', '9addech el détartrage?']

type CardOf<T extends Card['type']> = Extract<Card, { type: T }>
export type Step =
  | { name: 'start' | 'quick' | 'emergency' }
  | { name: 'name'; slot?: SlotOption }
  | { name: 'slots'; card: CardOf<'slots'> }
  | { name: 'confirm'; card: CardOf<'confirm'> }
  | { name: 'booked' | 'cancelled'; card: CardOf<'booked' | 'rescheduled' | 'cancelled'> }
export interface Panel { step: Step; message?: ChatMessage; quick: string[]; active: boolean; /** Waiting for the server. After an error the step is inactive, not busy: the way on is "Try again". */ busy: boolean; /** The slot just tapped, while the server answers. */ tapped?: string }

const isDemoIdentity = (text: string) => /\d{2} \d{3} \d{3}$/.test(text)
/** Only the life-threatening reply starts with a warning sign, and only code writes it. */
export const isEmergency = (m: ChatMessage) => m.trace.some((s) => s.name === 'safety_check') && m.text.startsWith('⚠️')

function cardStep(m: ChatMessage, types: Card['type'][]): Step | null {
  const card = m.cards.find((c) => types.includes(c.type))
  switch (card?.type) {
    case 'slots': return { name: 'slots', card }
    case 'confirm': return { name: 'confirm', card }
    case 'booked': case 'rescheduled': return { name: 'booked', card }
    case 'cancelled': return { name: 'cancelled', card }
    default: return null
  }
}

/** The one next step, always derived from the conversation and never stored. The order of the checks is the specification. */
export function panelState(messages: ChatMessage[]): Panel {
  const last = messages.at(-1)
  if (!last) return { step: { name: 'start' }, quick: STARTERS, active: true, busy: false }
  if (last.status !== 'done') return { ...panelState(messages.slice(0, -2)), active: false, busy: last.status === 'pending', tapped: messages.at(-2)?.action?.slot_id }

  const step = cardStep(last, ['slots', 'confirm', 'booked', 'rescheduled', 'cancelled'])
  if (step) return { step, message: last, quick: last.quick, active: true, busy: false }
  if (last.quick.some(isDemoIdentity)) {
    const id = messages.findLast((m) => m.action?.type === 'pick')?.action?.slot_id
    const offered = messages.flatMap((m) => m.cards).flatMap((c) => (c.type === 'slots' ? c.slots : []))
    return { step: { name: 'name', slot: offered.findLast((s) => s.id === id) }, message: last, quick: last.quick, active: true, busy: false }
  }
  if (last.quick.length) return { step: { name: 'quick' }, message: last, quick: last.quick, active: true, busy: false }
  if (isEmergency(last)) return { step: { name: 'emergency' }, message: last, quick: [], active: true, busy: false }
  // A question in between: the offered times are still valid on the server until a change is made.
  const earlier = messages.findLast((m) => m.status === 'done' && (isEmergency(m) || cardStep(m, ['slots', 'booked', 'rescheduled', 'cancelled'])))
  const again = earlier && !isEmergency(earlier) && cardStep(earlier, ['slots', 'booked', 'rescheduled', 'cancelled'])
  if (again) return { step: again, message: earlier, quick: [], active: true, busy: false }
  return { step: { name: 'start' }, quick: STARTERS, active: true, busy: false }
}
/** "amel-20261230-0900" gives "2026-12-30" */
export const slotDate = (id: string) => id.replace(/^[a-z]+-(\d{4})(\d{2})(\d{2})-.*$/, '$1-$2-$3')
