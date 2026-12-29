export type Lang = 'fr' | 'en' | 'ar' | 'derja'

export interface SlotOption { id: string; day: string; time: string; practitioner: string }
export interface Rows { service: string; when: string; practitioner: string; price: number; name?: string; phone?: string; minutes?: number; old_when?: string }

export type Card =
  | { type: 'slots'; service: string; slots: SlotOption[] }
  | { type: 'services'; services: { id: string; name: string; price: number; minutes: number; description: string }[] }
  | { type: 'appointments'; appointments: (Rows & { id: string })[] }
  | { type: 'confirm'; action: 'book' | 'reschedule' | 'cancel'; rows: Rows }
  | { type: 'booked' | 'rescheduled' | 'cancelled'; appointment_id: string; date: string; address: string; rows: Rows }

export interface ToolStep { name: string; args: Record<string, unknown>; result: string; by: 'model' | 'code' | 'rules' }
export interface Action { type: 'pick' | 'confirm' | 'change'; slot_id?: string }
export interface Final { text: string; lang: Lang; cards: Card[]; quick: string[]; trace: ToolStep[]; changed: boolean }

export type ChatEvent = ({ type: 'tool' } & ToolStep) | { type: 'token'; text: string } | ({ type: 'final' } & Final) | { type: 'error'; message: string }

export interface Appointment {
  key: string; id: string | null; practitioner_id: string; service: string; date: string; start: string; end: string
  patient: string; channel: 'web' | 'whatsapp' | 'desk'; mine: boolean
}
export interface Practitioner { id: string; name: string; initials: string; role: string; windows: Record<string, [string, string][]> }
export interface DashboardData {
  clinic: string; now: string; today: string; version: string; live: 'sse' | 'poll'
  practitioners: Practitioner[]
  week: { date: string; closed: 'closed' | 'holiday' | null; holiday: string | null; count: number }[]
  appointments: Appointment[]
  today_list: Appointment[]
  tasks: { id: number; reason: string; phone: string | null; channel: string; mine: boolean; created_at: string }[]
  stats: { today: number; web: number; whatsapp: number }
}

/** The visitor's own key: it shows their bookings unmasked and stays in this browser. */
export const sessionId = (() => {
  const fresh = crypto.randomUUID()
  try {
    const saved = localStorage.getItem('mawid-session') ?? fresh
    localStorage.setItem('mawid-session', saved)
    return saved
  } catch {
    return fresh // storage blocked: the session lasts as long as the page
  }
})()

export async function* sendMessage(message: string, action?: Action): AsyncGenerator<ChatEvent> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, message, action }),
  })
  if (res.status === 429) throw new Error('You have sent a lot of messages. Please wait a few minutes and try again.')
  if (!res.ok || !res.body) throw new Error('The assistant is not reachable. Please try again.')
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    const parts = (buffer + value).split('\n\n')
    buffer = parts.pop()!
    for (const part of parts) if (part.startsWith('data: ')) yield JSON.parse(part.slice(6)) as ChatEvent
  }
}

export async function fetchDashboard(day?: string): Promise<DashboardData> {
  const res = await fetch(`/api/dashboard${day ? `?day=${day}` : ''}`, { headers: { 'X-Session-Id': sessionId } })
  if (!res.ok) throw new Error(`dashboard ${res.status}`)
  return res.json() as Promise<DashboardData>
}
