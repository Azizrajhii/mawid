import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Wrench } from 'lucide-react'
import type { Action } from '../api'
import type { ChatMessage } from '../useChat'
import { htmlLang } from '../i18n'
import { CardView } from './Cards'

const STARTERS = ['Book a teeth cleaning', 'Prendre RDV', 'Tarifs', 'Horaires', 'Annuler mon RDV', '9addech el détartrage?']
const MAX_CHARS = 600

interface Props {
  messages: ChatMessage[]
  pending: boolean
  onSend: (text: string, action?: Action) => void
  onShowSteps: (message: ChatMessage) => void
  onShowAgenda: () => void
}

export function Chat({ messages, pending, onSend, onShowSteps, onShowAgenda }: Props) {
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const last = messages.at(-1)
  const quick = last ? (last.status === 'done' ? last.quick : []) : STARTERS

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [messages, quick.length])

  function send(text: string, action?: Action) {
    onSend(text, action)
    // The tapped button is disabled or gone: keep keyboard users in the conversation, without opening a phone's keyboard.
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus({ preventScroll: true })
    else list.current?.focus({ preventScroll: true })
  }
  function submit() {
    if (!draft.trim() || pending) return
    send(draft)
    setDraft('')
  }

  return (
    <section aria-label="Chat with the clinic" className="flex h-full min-h-0 flex-col overflow-hidden border-line bg-surface-2 lg:rounded-[2rem] lg:border lg:shadow-[0_12px_40px_-16px_rgb(27_36_48/0.25)]">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-bold text-on-accent">NA</span>
        <div className="min-w-0">
          <h2 className="truncate font-semibold leading-tight">Clinique Dentaire Nour El Ain</h2>
          <p className="text-sm text-muted">AI booking assistant · fictional clinic</p>
        </div>
      </header>

      <div ref={list} tabIndex={-1} role="log" aria-live="off" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4 outline-none">
        <div className="max-w-[88%] rounded-2xl rounded-es-md border border-line bg-surface px-3.5 py-2.5">
          <p>Hello! I can book, move or cancel an appointment, and answer questions about the clinic.</p>
          <p className="mt-1.5 text-muted">Write in English, <span lang="fr">français</span>, <span lang="ar" className="font-[system-ui]">العربية</span> or <span lang="aeb-Latn">Derja</span>.</p>
        </div>
        {messages.map((m) =>
          m.role === 'user' ? (
            <p key={m.id} dir="auto" className="max-w-[85%] animate-rise self-end whitespace-pre-wrap break-words rounded-2xl rounded-ee-md bg-accent px-3.5 py-2.5 text-on-accent">{m.text}</p>
          ) : (
            <Answer key={m.id} message={m} active={m === last && !pending} onSend={send} onShowSteps={onShowSteps} onShowAgenda={onShowAgenda} />
          ),
        )}
      </div>

      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-3" aria-label="Suggestions" role="group">
          {quick.map((q) => (
            <button key={q} dir="auto" onClick={() => send(q)} className="min-h-10 animate-rise rounded-full border border-line-strong bg-surface px-3.5 text-sm font-medium transition-colors hover:border-accent hover:text-accent-text">{q}</button>
          ))}
        </div>
      )}

      <form className="flex items-end gap-2 border-t border-line bg-surface p-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <textarea
          ref={input}
          rows={1}
          dir="auto"
          value={draft}
          maxLength={MAX_CHARS}
          aria-label="Your message"
          placeholder="Write a message"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          className="field-sizing-content max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-line-strong bg-surface-2 px-3.5 py-2.5 placeholder:text-muted focus-visible:outline-offset-0"
        />
        <button type="submit" aria-label="Send" disabled={!draft.trim() || pending} className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-colors hover:bg-accent-hover disabled:bg-surface-3 disabled:text-muted">
          <ArrowUp className="size-5" aria-hidden />
        </button>
      </form>
      <p className="sr-only" role="status">{pending ? 'The assistant is typing' : last?.role === 'assistant' ? last.text : ''}</p>
    </section>
  )
}

interface AnswerProps { message: ChatMessage; active: boolean; onSend: Props['onSend']; onShowSteps: Props['onShowSteps']; onShowAgenda: () => void }

function Answer({ message: m, active, onSend, onShowSteps, onShowAgenda }: AnswerProps) {
  return (
    <div className="flex w-[92%] animate-rise flex-col items-start gap-2" dir={m.lang === 'ar' ? 'rtl' : 'ltr'} lang={htmlLang[m.lang]}>
      {m.text ? (
        <p dir="auto" className={`whitespace-pre-wrap break-words rounded-2xl rounded-es-md border bg-surface px-3.5 py-2.5 ${m.status === 'error' ? 'border-line-strong text-muted' : 'border-line'}`}>{m.text}</p>
      ) : (
        <p className="flex h-11 items-center gap-1.5 rounded-2xl rounded-es-md border border-line bg-surface px-4" aria-hidden>
          {[0, 1, 2].map((i) => <span key={i} className="size-2 animate-dot rounded-full bg-muted" style={{ animationDelay: `${i * 0.16}s` }} />)}
        </p>
      )}
      {m.cards.map((card, i) => <CardView key={i} card={card} lang={m.lang} active={active} onSend={onSend} onShowAgenda={onShowAgenda} />)}
      {m.status === 'done' && m.trace.length > 0 && (
        <button lang="en" dir="ltr" onClick={() => onShowSteps(m)} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-[0.8125rem] text-muted underline-offset-4 hover:text-accent-text hover:underline">
          <Wrench className="size-3.5" aria-hidden /> {m.trace.length === 1 ? '1 step' : `${m.trace.length} steps`} by the agent
        </button>
      )}
    </div>
  )
}
