import { useCallback, useState } from 'react'
import { flushSync } from 'react-dom'
import { CalendarDays, ExternalLink, MessageCircle, Moon, Sparkles, Sun } from 'lucide-react'
import type { Card, ToolStep } from './api'
import { useChat } from './useChat'
import { useDashboard } from './useDashboard'
import { Chat } from './components/Chat'
import { Dashboard } from './components/Dashboard'
import { StepsDrawer } from './components/StepsDrawer'

const LINKS = [
  ['Portfolio', 'https://azizrajhii.github.io'],
  ['Upwork', 'https://www.upwork.com/freelancers/~0133b594276e5c594c'],
  ['Code', 'https://github.com/Azizrajhii/mawid'],
]

export default function App() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [tab, setTab] = useState<'chat' | 'agenda'>('chat')
  const [day, setDay] = useState<string>()
  const [highlight, setHighlight] = useState<string | null>(null)
  const [unseen, setUnseen] = useState(false)
  const [steps, setSteps] = useState<ToolStep[] | null>(null)
  const { data, failed, refresh } = useDashboard(day)

  const onChange = useCallback((card: Card | undefined) => {
    if (card && (card.type === 'booked' || card.type === 'rescheduled')) {
      setDay(card.date) // the agenda opens on the new booking
      setHighlight(card.appointment_id)
      setUnseen(true)
    }
    void refresh()
  }, [refresh])
  const { messages, send, retry, pending } = useChat(onChange)

  function toggleTheme() {
    const next = !dark
    flushSync(() => setDark(next))
    document.documentElement.classList.toggle('dark', next)
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    try {
      localStorage.setItem('mawid-theme', next ? 'dark' : 'light')
    } catch { /* storage blocked: the choice lasts as long as the page */ }
  }
  const showAgenda = () => {
    setTab('agenda')
    setUnseen(false)
  }

  const tabs = [
    { id: 'chat' as const, label: 'Chat', Icon: MessageCircle, open: () => setTab('chat') },
    { id: 'agenda' as const, label: 'Clinic dashboard', Icon: CalendarDays, open: showAgenda },
  ]
  return (
    <div className="mx-auto flex min-h-dvh max-w-[104.5rem] flex-col lg:h-dvh lg:min-h-[44rem] lg:px-9">
      <div className="flex h-dvh min-h-0 flex-col max-lg:px-3 lg:h-auto lg:flex-1">
        <header className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-2.5 lg:py-3.5 xl:grid-cols-[1fr_auto_1fr]">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" width="38" height="38" />
            <div>
              <h1 className="title text-[1.4375rem] leading-none">mawid<span className="text-accent">.</span></h1>
              <p className="mt-1 text-xs leading-tight text-muted">An AI agent that books appointments by chat</p>
            </div>
          </div>
          <p className="flex items-center justify-center gap-2 rounded-[7px] border border-warn-line bg-warn-soft px-3 py-1.5 text-center text-xs font-bold text-warn-ink max-xl:order-last max-xl:col-span-full"><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-peach" /> DEMO: fictional clinic. Don't enter real personal data. Bookings are wiped every night.</p>
          <div className="flex items-center justify-end gap-2">
            <button onClick={() => setSteps(messages.findLast((m) => m.role === 'assistant')?.trace ?? [])} className="btn border-line max-sm:w-11 max-sm:px-0"><Sparkles className="size-4" aria-hidden /> <span className="max-sm:sr-only">How it works</span></button>
            <button onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="icon-button">{dark ? <Sun className="size-[1.125rem]" aria-hidden /> : <Moon className="size-[1.125rem]" aria-hidden />}</button>
          </div>
        </header>

        <div role="group" aria-label="View" className="mb-2 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 lg:hidden">
          {tabs.map(({ id, label, Icon, open }) => (
            <button key={id} aria-pressed={tab === id} onClick={open} className={`flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-bold ${tab === id ? 'bg-accent-soft text-accent-text' : 'text-muted'}`}>
              <Icon className="size-4" aria-hidden /> {label}
              {id === 'agenda' && unseen && tab !== 'agenda' && <span className="size-2 rounded-full bg-accent"><span className="sr-only">new booking</span></span>}
            </button>
          ))}
        </div>

        <main className="min-h-0 flex-1 max-lg:pb-2 lg:grid lg:grid-cols-[minmax(22rem,0.82fr)_minmax(0,1.18fr)] lg:gap-4.5">
          <div className={`h-full min-h-0 ${tab === 'chat' ? '' : 'max-lg:hidden'}`}>
            <Chat messages={messages} pending={pending} onSend={(t, a) => void send(t, a)} onRetry={retry} onShowSteps={(m) => setSteps(m.trace)} onShowAgenda={showAgenda} />
          </div>
          <div className={`h-full min-h-0 ${tab === 'agenda' ? '' : 'max-lg:hidden'}`}>
            <Dashboard data={data} failed={failed} day={day ?? data?.today ?? ''} highlight={highlight} open={tab === 'agenda'} onDay={setDay} onRetry={() => void refresh()} />
          </div>
        </main>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-5 px-3 text-xs text-muted max-sm:justify-center lg:px-0">
        <span>Made by <strong className="text-text">Aziz Rajhi</strong></span>
        <span className="flex gap-3">
          {LINKS.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 underline-offset-4 hover:text-accent-text hover:underline">{label} <ExternalLink className="size-3" aria-hidden /></a>)}
        </span>
        <span className="max-sm:hidden">A demo, not a real clinic</span>
      </footer>
      <StepsDrawer steps={steps} onClose={() => setSteps(null)} />
    </div>
  )
}
