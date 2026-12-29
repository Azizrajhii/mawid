import { useRef, useState } from 'react'
import { sendMessage, type Action, type Card, type Lang, type ToolStep } from './api'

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

export function useChat(onChange: (card: Card | undefined) => void) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const busy = useRef(false)
  const nextId = useRef(1)

  async function send(text: string, action?: Action) {
    text = text.trim()
    if (!text || busy.current) return
    busy.current = true
    const id = nextId.current
    nextId.current += 2
    const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date())
    setMessages((m) => [...m, { ...blank, id, role: 'user', text, time, action, status: 'done' }, { ...blank, id: id + 1, role: 'assistant', text: '', time, status: 'pending' }])
    const patch = (change: (m: ChatMessage) => Partial<ChatMessage>) => setMessages((all) => all.map((m) => (m.id === id + 1 ? { ...m, ...change(m) } : m)))
    try {
      let finished = false
      for await (const event of sendMessage(text, action)) {
        if (event.type === 'tool') patch((m) => ({ trace: [...m.trace, event] }))
        else if (event.type === 'token') patch((m) => ({ text: m.text + event.text }))
        else if (event.type === 'error') throw new Error(event.message)
        else {
          finished = true
          patch(() => ({ ...event, status: 'done' }))
          if (event.changed) onChange(event.cards[0])
        }
      }
      if (!finished) throw new Error('The connection was cut. Please try again.')
    } catch (e) {
      const text = e instanceof TypeError ? 'No connection to the assistant. Check your network and try again.' : (e as Error).message
      patch(() => ({ status: 'error', text, cards: [], quick: [] }))
    } finally {
      busy.current = false
    }
  }

  /** Sends the last message again, in place of the failed exchange. */
  function retry() {
    const failed = messages.at(-2)
    if (!failed || busy.current) return
    setMessages((m) => m.slice(0, -2))
    void send(failed.text, failed.action)
  }

  return { messages, send, retry, pending: messages.at(-1)?.status === 'pending' }
}
