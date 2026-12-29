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

export type Channel = 'web' | 'whatsapp' | 'desk'
export interface Move { from_practitioner_id: string; from: string; to_practitioner_id: string; to: string; at: string }
export interface Visit {
  /** Public, and stable when the visit is moved. */
  ref: string
  key: string
  /** The booking number: only for the visitor who made it. */
  id: string | null
  status: 'booked' | 'cancelled'
  practitioner_id: string; service: string; price: number; date: string; start: string; end: string
  patient: string; patient_ref: string; channel: Channel; mine: boolean
  booked_at: string; moves: Move[]; cancelled_at: string | null
}
export interface Practitioner { id: string; name: string; initials: string; role: string; windows: Record<string, [string, string][]> }
export interface DashboardData {
  clinic: string; now: string; today: string; day: string; version: string; live: 'sse' | 'poll'
  practitioners: Practitioner[]
  week: { date: string; closed: 'closed' | 'holiday' | null; holiday: string | null; count: number }[]
  appointments: Visit[]
  today_list: Visit[]
  latest: Visit[]
  highlight: Visit | null
  tasks: { id: number; reason: string; phone: string | null; channel: Channel; mine: boolean; created_at: string }[]
  kpis: {
    visits_today: number
    week: { from: string; to: string; total: number } & Record<Channel, number>
    booked_today: Record<Channel, number>
    cancelled_7d: number
    callbacks_open: number
  }
}
interface PatientVisit { date: string; start: string; service: string }
export interface Patient { ref: string; name: string; phone: string; mine: boolean; visits: number; cancelled: number; last: PatientVisit | null; next: PatientVisit | null; channel: Channel }
export interface Callback { id: number; reason: string; phone: string | null; channel: Channel; mine: boolean; created_at: string; done_at: string | null }

type Text = { fr: string; en: string; ar?: string }
type Hours = Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', [string, string]>>
export interface ClinicData {
  notice: string; lead_time_hours: number; booking_horizon_days: number; opening_hours: Hours
  practitioners: { id: string; name: string; role: Text; hours: Hours; lunch: [string, string]; services: string[] }[]
  services: { id: string; minutes: number; price: number; name: Text; description: Text; aliases: string[] }[]
  holidays: { date: string; name: Text }[]
  info: Record<string, Text>
  faq: { q: Text; a: Text }[]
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
  if (res.status === 429) throw new Error('Too many messages. Please wait a few minutes and try again.')
  if (!res.ok || !res.body) throw new Error('Something went wrong. Please try again.')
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

/** Carries the HTTP status, so a page can tell "gone" (404) and "too many" (429) from the rest. */
export class ApiError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}
async function request<T>(path: string, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const res = await fetch(`/api${path}`, { method, headers: { 'X-Session-Id': sessionId } })
  if (!res.ok) throw new ApiError(res.status)
  return res.json() as Promise<T>
}

export function fetchDashboard({ day, booking }: { day?: string; booking?: string }) {
  const query = new URLSearchParams({ ...(day && { day }), ...(booking && { booking }) }).toString()
  return request<DashboardData>(`/dashboard${query && `?${query}`}`)
}
export const fetchPatients = () => request<{ patients: Patient[] }>('/patients')
export const fetchPatient = (ref: string) => request<{ patient: Patient; visits: Visit[] }>(`/patients/${encodeURIComponent(ref)}`)
export const fetchCallbacks = () => request<{ open: number; callbacks: Callback[] }>('/callbacks')
export const setCallback = (id: number, action: 'done' | 'undo') => request<{ open: number; callback: Callback }>(`/callbacks/${id}/${action}`, 'POST')
export const fetchClinic = () => request<ClinicData>('/clinic')
export const fetchHealth = () => request<{ whatsapp: boolean }>('/health')
