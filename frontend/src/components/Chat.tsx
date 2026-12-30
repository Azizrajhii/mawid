import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, HeartPulse, Phone, RefreshCw, Send, ShieldAlert } from 'lucide-react'
import type { Action, Card, Lang } from '../api'
import { retry, send, type ChatMessage } from '../chatStore'
import { count, longDate, tunisNow } from '../format'
import { htmlLang, labels } from '../i18n'
import { Message } from './Message'
import { isEmergency, slotDate } from '../panelState'

const MAX_CHARS = 600
type Say = (text: string, action?: Action) => void

interface Props {
  messages: ChatMessage[]
  pending: boolean
  onShowSteps: (message: ChatMessage) => void
  /** The booking panel. It sits between the log and the composer, so the reading order is the visual one on phones. */
  children: (say: Say) => ReactNode
}

export function Chat({ messages, pending, onShowSteps, children }: Props) {
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const last = messages.at(-1)
  const [firstNew] = useState(last?.id ?? 0)

  // Follow the conversation, but never past the start of the newest question. The log also changes height with the panel below it.
  useEffect(() => {
    const el = list.current!
    if (!messages.length) return
    const follow = (behavior: ScrollBehavior) => {
      const question = [...el.querySelectorAll<HTMLElement>('[data-question]')].at(-1)
      const top = Math.min(el.scrollHeight - el.clientHeight, question ? question.offsetTop - 12 : Infinity)
      if (Math.abs(top - el.scrollTop) > 1) el.scrollTo({ top, behavior })
    }
    follow('smooth')
    let height = el.clientHeight
    const resized = new ResizeObserver(() => {
      if (el.clientHeight === height) return
      height = el.clientHeight
      follow('auto')
    })
    resized.observe(el)
    return () => resized.disconnect()
  }, [messages])

  /** The tapped button is disabled or gone: keep keyboard users in the conversation, without opening a phone's keyboard. */
  function refocus() {
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus({ preventScroll: true })
    else list.current?.focus({ preventScroll: true })
  }
  const say: Say = (text, action) => {
    void send(text, action)
    refocus()
  }
  function submit() {
    if (!draft.trim() || pending) return
    say(draft)
    setDraft('')
  }

  return (
    <section aria-label="Chat with the clinic" className="contents">
      <div ref={list} tabIndex={-1} role="log" aria-live="off" aria-label="Conversation" className="log">
        <div className="max-lg:hidden">
          <h2 className="text-lg font-semibold leading-tight">Clinique Dentaire Nour El Ain</h2>
          <p className="text-2xs text-text-muted">AI booking assistant, fictional clinic</p>
        </div>
        <p className="text-2xs text-text-muted max-lg:hidden">Today, {tunisNow({ day: 'numeric', month: 'short' })}</p>
        <div className="bubble bubble-agent">
          <p className="font-semibold lg:hidden">Clinique Dentaire Nour El Ain</p>
          <p>Hello! I can book, move or cancel an appointment, and answer questions about the clinic.</p>
          <p className="mt-1.5">Write in English, <span lang="fr">français</span>, <bdi className="font-[system-ui]">العربية</bdi> or Derja.</p>
          <p className="mt-1.5 text-text-muted lg:hidden">AI can make mistakes. Clinic rules are enforced in code.</p>
        </div>
        {messages.map((m) => {
          const enter = m.id > firstNew ? '' : undefined
          return m.role === 'user' ? (
            <p key={m.id} dir="auto" lang={/[\u0600-\u06ff]/.test(m.text) ? 'ar' : undefined} data-question="" data-enter={enter} className="bubble bubble-patient"><Message text={m.text} /></p>
          ) : (
            <Answer key={m.id} message={m} enter={enter} active={m === last && !pending} onSend={say} onRetry={m === last ? () => { retry(); refocus() } : undefined} onShowSteps={onShowSteps} />
          )
        })}
      </div>

      {children(say)}

      <form className="composer" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="flex items-end gap-2">
          <textarea
            ref={input}
            rows={1}
            dir="auto"
            value={draft}
            maxLength={MAX_CHARS}
            aria-label="Your message"
            placeholder="Ask for an appointment…"
            enterKeyHint="send"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            className="field field-sizing-content max-h-24 flex-1 resize-none py-3 leading-6"
          />
          <button type="submit" aria-label="Send" disabled={!draft.trim() || pending} className="btn btn-primary w-12 shrink-0 px-0"><Send className="size-5" strokeWidth={1.75} aria-hidden /></button>
        </div>
        <p className="mt-2 text-2xs text-text-muted max-lg:hidden">AI can make mistakes. Clinic rules are enforced in code.</p>
      </form>
      <p className="sr-only" role="status">{spoken(last)}</p>
    </section>
  )
}

function spoken(last: ChatMessage | undefined) {
  if (last?.role !== 'assistant') return ''
  if (last.status === 'pending') return 'The assistant is typing'
  if (last.status === 'error') return 'The message did not get through. A retry button is in the conversation.'
  const slots = last.cards.find((c) => c.type === 'slots')?.slots
  if (!slots?.length) return last.text
  const first = longDate(slots.map((s) => slotDate(s.id)).sort()[0])
  return `${last.text} ${slots.length === 1 ? `1 time suggested, on ${first}.` : `${slots.length} times suggested, first day ${first}.`}`
}

interface AnswerProps { message: ChatMessage; enter?: ''; active: boolean; onSend: Say; onRetry?: () => void; onShowSteps: Props['onShowSteps'] }

function Answer({ message: m, enter, active, onSend, onRetry, onShowSteps }: AnswerProps) {
  return (
    <div className="flex flex-col items-start gap-2" dir={m.lang === 'ar' ? 'rtl' : 'ltr'} lang={htmlLang[m.lang]}>
      <Reply message={m} enter={enter} onRetry={onRetry} />
      {m.cards.map((card, i) => <ListCard key={i} card={card} lang={m.lang} active={active} onSend={onSend} />)}
      {m.status === 'done' && (
        <p lang="en" dir="ltr" className="-my-1 flex items-center gap-2 px-1 text-2xs text-text-muted">
          <span>{m.time}</span>
          {m.trace.length > 0 && <button type="button" onClick={() => onShowSteps(m)} className="min-h-11 px-1 underline underline-offset-3 hover:text-text">{count(m.trace.length, 'step')} by the agent</button>}
        </p>
      )}
    </div>
  )
}

function Reply({ message: m, enter, onRetry }: { message: ChatMessage; enter?: ''; onRetry?: () => void }) {
  if (m.status === 'error') {
    return (
      <div className="flex w-full gap-3 rounded-(--radius-surface) bg-surface p-4 shadow-[inset_0_0_0_1px_var(--color-danger)]">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-danger" strokeWidth={1.75} aria-hidden />
        <div>
          <p>{m.text}</p>
          {onRetry && <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={onRetry}><RefreshCw className="size-4" strokeWidth={1.75} aria-hidden /> Try again</button>}
        </div>
      </div>
    )
  }
  if (!m.text) {
    return <p className="typing bubble bubble-agent flex h-11 items-center gap-1.5" aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="size-1.5 rounded-full bg-text-muted" />)}</p>
  }
  // The safety check runs in code and writes these replies itself.
  if (!m.trace.some((s) => s.name === 'safety_check')) return <p dir="auto" data-enter={enter} className="bubble bubble-agent"><Message text={m.text} /></p>
  const emergency = isEmergency(m)
  const Icon = emergency ? HeartPulse : ShieldAlert
  return (
    <div data-testid={emergency ? 'emergency' : 'safety'} className={`flex w-full gap-3 rounded-(--radius-surface) p-4 ${emergency ? 'bg-danger-soft text-danger-ink shadow-[inset_0_0_0_2px_var(--color-danger)]' : 'bg-raised text-text shadow-[inset_0_0_0_1px_var(--color-border-strong)]'}`}>
      <Icon className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      <div>
        {emergency && <p aria-hidden className="type-time mb-2 text-4xl">190</p>}
        <p dir="auto" className={emergency ? 'font-semibold' : ''}><Message text={m.text.replace(/^⚠️\s*/, '')} /></p>
        {m.text.includes('190') && <a href="tel:190" className={`btn mt-3 ${emergency ? 'btn-danger' : 'btn-secondary btn-sm'}`}><Phone className="size-5" strokeWidth={1.75} aria-hidden /> 190 (SAMU)</a>}
      </div>
    </div>
  )
}

/** Lists belong to the conversation. Every card that asks for a decision is in the booking panel. */
function ListCard({ card, lang, active, onSend }: { card: Card; lang: Lang; active: boolean; onSend: Say }) {
  const t = labels[lang]
  if (card.type === 'services') {
    return (
      <ul className="panel w-full divide-y divide-border overflow-hidden px-1">
        {card.services.map((s) => (
          <li key={s.id}>
            <button type="button" disabled={!active} onClick={() => onSend(s.name)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-(--radius-control) px-3 py-1.5 text-start leading-tight enabled:hover:bg-raised">
              <span className="font-semibold">{s.name} <span className="block text-2xs font-normal text-text-muted">{s.minutes} {t.min}</span></span>
              <bdi className="type-time shrink-0 text-xl">{s.price} TND</bdi>
            </button>
          </li>
        ))}
      </ul>
    )
  }
  if (card.type !== 'appointments') return null
  return (
    <ul className="panel w-full divide-y divide-border px-4">
      {card.appointments.map((a) => (
        <li key={a.id} className="py-3"><p className="font-semibold first-letter:uppercase">{a.when}</p><p className="text-text-muted"><bdi>{a.service}</bdi>, <bdi>{a.practitioner}</bdi></p></li>
      ))}
    </ul>
  )
}
