import { useSyncExternalStore } from 'react'
import { sendMessage, type Action, type Card, type Lang, type ToolStep } from './api'
import { refresh } from './clinicStore'
import { tunisNow } from './format'

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  time: string
  /** What the patient tapped, kept on their message so that it can be sent again after an error. */
  action?: Action
  lang: Lang
  status: 'pending' | 'done' | 'error'
  cards: Card[]
  quick: string[]
  trace: ToolStep[]
}

const blank = { lang: 'en' as Lang, cards: [], quick: [], trace: [] }

/* Outside React: the conversation survives a visit to the clinic's side, and a running reply can finish there. */
let messages: ChatMessage[] = []
let busy = false
let nextId = 1
const listeners = new Set<() => void>()
function set(next: ChatMessage[]) {
  messages = next
  listeners.forEach((listener) => listener())
}

export async function send(text: string, action?: Action) {
  text = text.trim()
  if (!text || busy) return
  busy = true
  const id = nextId
  nextId += 2
  const time = tunisNow({ hour: '2-digit', minute: '2-digit' })
  set([...messages, { ...blank, id, role: 'user', text, time, action, status: 'done' }, { ...blank, id: id + 1, role: 'assistant', text: '', time, status: 'pending' }])
  const patch = (change: (m: ChatMessage) => Partial<ChatMessage>) => set(messages.map((m) => (m.id === id + 1 ? { ...m, ...change(m) } : m)))
  try {
    let finished = false
    for await (const event of sendMessage(text, action)) {
      if (event.type === 'tool') patch((m) => ({ trace: [...m.trace, event] }))
      else if (event.type === 'token') patch((m) => ({ text: m.text + event.text }))
      else if (event.type === 'error') throw new Error(event.message)
      else {
        finished = true
        patch(() => ({ ...event, status: 'done' }))
        if (event.changed) void refresh()
      }
    }
    if (!finished) throw new Error('The connection was cut. Please try again.')
  } catch (e) {
    const text = e instanceof TypeError ? 'No connection to the assistant. Check your network and try again.' : (e as Error).message
    patch(() => ({ status: 'error', text, cards: [], quick: [] }))
  } finally {
    busy = false
  }
}

/** Sends the last message again, in place of the failed exchange. */
export function retry() {
  const failed = messages.at(-2)
  if (!failed || busy) return
  set(messages.slice(0, -2))
  void send(failed.text, failed.action)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useMessages = () => useSyncExternalStore(subscribe, () => messages)
