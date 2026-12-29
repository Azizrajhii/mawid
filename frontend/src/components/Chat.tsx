import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Activity, AlertCircle, HeartPulse, Languages, Phone, RefreshCw, Send, ShieldAlert, Sparkles, Wrench } from 'lucide-react'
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
  onRetry: () => void
  onShowSteps: (message: ChatMessage) => void
  onShowAgenda: () => void
}

export function Chat({ messages, pending, onSend, onRetry, onShowSteps, onShowAgenda }: Props) {
  const [draft, setDraft] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const last = messages.at(-1)
  const quick = last ? (last.status === 'done' ? last.quick : []) : STARTERS

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [messages, quick.length])

  /** The tapped button is disabled or gone: keep keyboard users in the conversation, without opening a phone's keyboard. */
  function refocus() {
    if (window.matchMedia('(hover: hover)').matches) input.current?.focus({ preventScroll: true })
    else list.current?.focus({ preventScroll: true })
  }
  function send(text: string, action?: Action) {
    onSend(text, action)
    refocus()
  }
  function submit() {
    if (!draft.trim() || pending) return
    send(draft)
    setDraft('')
  }

  return (
    <section aria-label="Chat with the clinic" className="panel flex h-full min-h-0 flex-col overflow-hidden">
      <header className="flex items-center gap-3 border-b border-line px-3.5 py-3 lg:px-4.5 lg:py-4">
        <ClinicAvatar />
        <div className="min-w-0">
          <h2 className="truncate text-[0.9375rem] font-bold leading-tight">Clinique Dentaire Nour El Ain</h2>
          <p className="mt-0.5 text-xs text-muted">AI booking assistant · fictional clinic</p>
        </div>
      </header>

      <div ref={list} tabIndex={-1} role="log" aria-live="off" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-3 py-4 text-sm leading-normal outline-none lg:px-4.5">
        <p className="eyebrow flex items-center justify-center gap-3 before:h-px before:w-1/5 before:bg-line after:h-px after:w-1/5 after:bg-line">Today · {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date())}</p>
        <Row>
          <div className={`${bubble} border-line bg-surface-2`}>
            <p>Hello! I can book, move or cancel an appointment, and answer questions about the clinic.</p>
            <p className="mt-1.5">Write in English, <span lang="fr">français</span>, <span lang="ar" className="font-[system-ui]">العربية</span> or <span lang="aeb-Latn">Derja</span>.</p>
            <p aria-hidden className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2 text-xs font-bold text-muted"><Languages className="size-3.5" /> EN · FR · AR · TN</p>
          </div>
        </Row>
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex max-w-[88%] animate-rise flex-col items-end gap-1 self-end">
              <p dir="auto" className="whitespace-pre-wrap break-words rounded-[13px] rounded-ee-[4px] bg-accent px-3.5 py-2.5 text-on-accent">{m.text}</p>
              <span className="px-1 text-xs tabular-nums text-muted">{m.time}</span>
            </div>
          ) : (
            <Answer key={m.id} message={m} active={m === last && !pending} onSend={send} onRetry={m === last ? () => { onRetry(); refocus() } : undefined} onShowSteps={onShowSteps} onShowAgenda={onShowAgenda} />
          ),
        )}
        {quick.length > 0 && (
          <div className="ps-9" aria-label="Suggestions" role="group">
            {!last && <p className="eyebrow mb-2">Try a quick request</p>}
            <div className="flex flex-wrap gap-2">
              {quick.map((q) => (
                <button key={q} dir="auto" onClick={() => send(q)} className={`min-h-11 rounded-[9px] border border-line-strong bg-surface px-3 text-[0.8125rem] font-bold transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent-text ${last ? 'animate-rise' : ''}`}>{q}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      <form className="border-t border-line px-3 py-2.5 lg:px-4 lg:py-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <p className="mb-2 flex justify-between gap-3 text-xs text-muted max-lg:hidden"><span className="flex items-center gap-1.5 font-bold text-accent-text"><Sparkles className="size-3.5" aria-hidden /> Mawid AI</span> Fictional demo environment</p>
        <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-surface-2 p-1 focus-within:border-accent focus-within:outline-2 focus-within:outline-accent">
          <textarea
            ref={input}
            rows={1}
            dir="auto"
            value={draft}
            maxLength={MAX_CHARS}
            aria-label="Your message"
            placeholder="Ask for an appointment…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
            className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2.5 text-base leading-6 outline-none placeholder:text-muted lg:text-sm lg:leading-6"
          />
          <button type="submit" aria-label="Send" disabled={!draft.trim() || pending} className="grid size-11 shrink-0 place-items-center rounded-[9px] bg-accent text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-45">
            <Send className="size-[1.125rem]" aria-hidden />
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">AI can make mistakes. Clinic rules are enforced in code.</p>
      </form>
      <p className="sr-only" role="status">{pending ? 'The assistant is typing' : last?.role === 'assistant' ? last.text : ''}</p>
    </section>
  )
}

const bubble = 'whitespace-pre-wrap break-words rounded-[13px] rounded-es-[4px] border px-3.5 py-2.5'

function ClinicAvatar({ small }: { small?: boolean }) {
  return (
    <span aria-hidden className={`relative grid shrink-0 place-items-center bg-accent-soft font-display font-extrabold text-accent-text ${small ? 'size-7 rounded-[9px] text-xs' : 'size-10 rounded-[13px] text-xs'}`}>
      NA
      <span className={`absolute -bottom-1 -end-1 grid place-items-center rounded-full border-2 border-surface bg-accent text-on-accent ${small ? 'size-3.5' : 'size-[1.125rem]'}`}><Activity className={small ? 'size-2' : 'size-2.5'} /></span>
    </span>
  )
}

/** The clinic's side of the conversation: avatar, then the bubble and its cards. */
function Row({ children }: { children: ReactNode }) {
  return <div className="flex items-start gap-2"><ClinicAvatar small /><div className="flex min-w-0 flex-1 flex-col items-start gap-2">{children}</div></div>
}

interface AnswerProps { message: ChatMessage; active: boolean; onSend: Props['onSend']; onRetry?: () => void; onShowSteps: Props['onShowSteps']; onShowAgenda: () => void }

function Answer({ message: m, active, onSend, onRetry, onShowSteps, onShowAgenda }: AnswerProps) {
  return (
    <div className="animate-rise" dir={m.lang === 'ar' ? 'rtl' : 'ltr'} lang={htmlLang[m.lang]}>
      <Row>
        <Reply message={m} onRetry={onRetry} />
        {m.cards.map((card, i) => <CardView key={i} card={card} lang={m.lang} active={active} onSend={onSend} onShowAgenda={onShowAgenda} />)}
        {m.status === 'done' && (
          <div lang="en" dir="ltr" className="flex items-center gap-2 px-1 text-xs text-muted">
            <span className="tabular-nums">{m.time}</span>
            {m.trace.length > 0 && <button onClick={() => onShowSteps(m)} className="-my-2 inline-flex min-h-11 items-center gap-1.5 px-1 underline-offset-4 hover:text-accent-text hover:underline"><Wrench className="size-3.5" aria-hidden /> {m.trace.length === 1 ? '1 step' : `${m.trace.length} steps`} by the agent</button>}
          </div>
        )}
      </Row>
    </div>
  )
}

function Reply({ message: m, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
  if (m.status === 'error') {
    return (
      <div className="flex w-full gap-2.5 rounded-[11px] border border-danger-line bg-danger-soft p-3 text-danger-ink">
        <AlertCircle className="mt-0.5 size-[1.125rem] shrink-0" aria-hidden />
        <div>
          <p>{m.text}</p>
          {onRetry && <button className="btn mt-2.5" onClick={onRetry}><RefreshCw className="size-4" aria-hidden /> Try again</button>}
        </div>
      </div>
    )
  }
  if (!m.text) {
    return (
      <p className={`${bubble} flex h-11 items-center gap-1.5 border-line bg-surface-2`} aria-hidden>
        {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-dot rounded-full bg-muted" style={{ animationDelay: `${i * 0.15}s` }} />)}
      </p>
    )
  }
  // The safety check runs in code and writes these replies itself. Only the life-threatening one starts with a warning sign.
  const safety = m.trace.some((s) => s.name === 'safety_check')
  const emergency = safety && m.text.startsWith('⚠️')
  if (!safety) return <p dir="auto" className={`${bubble} border-line bg-surface-2`}>{m.text}</p>
  const Icon = emergency ? HeartPulse : ShieldAlert
  return (
    <div data-testid={emergency ? 'emergency' : 'safety'} className={`flex w-full gap-2.5 rounded-[11px] border p-3 ${emergency ? 'border-danger-line bg-danger-soft text-danger-ink' : 'border-warn-line bg-warn-soft text-warn-ink'}`}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p dir="auto" className={emergency ? 'font-semibold' : ''}>{m.text.replace(/^⚠️\s*/, '')}</p>
        {m.text.includes('190') && <a href="tel:190" className={`btn mt-2.5 ${emergency ? 'btn-danger' : ''}`}><Phone className="size-4" aria-hidden /> 190 (SAMU)</a>}
      </div>
    </div>
  )
}
