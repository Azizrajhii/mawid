import { useCallback, useState } from 'react'
import { flushSync } from 'react-dom'
import { CalendarDays, Info, MessageCircle, Moon, Sun } from 'lucide-react'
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
  const { messages, send, pending } = useChat(onChange)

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
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:min-h-[44rem]">
      <div className="flex h-dvh min-h-0 flex-col lg:h-auto lg:flex-1">
        <p className="bg-accent-soft px-4 py-2 text-center text-sm font-medium text-accent-text">Demo: fictional clinic. Don't enter real personal data. Bookings are wiped every night.</p>
        <header className="flex items-center justify-between gap-3 px-4 py-2.5 lg:px-6 lg:py-3.5">
          <h1 className="flex items-center gap-2.5">
            <img src="/favicon.svg" alt="" width="32" height="32" />
            <span className="text-lg font-bold tracking-tight">Mawid</span>
            <span className="text-muted max-md:sr-only">An AI agent that books appointments by chat</span>
          </h1>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setSteps(messages.findLast((m) => m.role === 'assistant')?.trace ?? [])} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-surface-3"><Info className="size-[1.125rem]" aria-hidden /> How it works</button>
            <button onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="grid size-11 place-items-center rounded-xl hover:bg-surface-3">{dark ? <Sun className="size-5" aria-hidden /> : <Moon className="size-5" aria-hidden />}</button>
          </div>
        </header>

        <div role="group" aria-label="View" className="mx-4 mb-2 grid grid-cols-2 gap-1 rounded-2xl bg-surface-3 p-1 lg:hidden">
          {tabs.map(({ id, label, Icon, open }) => (
            <button key={id} aria-pressed={tab === id} onClick={open} className={`relative flex min-h-11 items-center justify-center gap-2 rounded-xl text-[0.9375rem] font-semibold ${tab === id ? 'bg-surface shadow-sm' : 'text-muted'}`}>
              <Icon className="size-[1.125rem]" aria-hidden /> {label}
              {id === 'agenda' && unseen && tab !== 'agenda' && <span className="absolute end-2 top-2 size-2.5 rounded-full bg-accent"><span className="sr-only">new booking</span></span>}
            </button>
          ))}
        </div>

        <main className="min-h-0 flex-1 lg:grid lg:grid-cols-[24.5rem_minmax(0,1fr)] lg:gap-6 lg:px-6">
          <div className={`h-full min-h-0 ${tab === 'chat' ? '' : 'max-lg:hidden'}`}>
            <Chat messages={messages} pending={pending} onSend={(t, a) => void send(t, a)} onShowSteps={(m) => setSteps(m.trace)} onShowAgenda={showAgenda} />
          </div>
          <div className={`h-full min-h-0 overflow-y-auto lg:overflow-visible ${tab === 'agenda' ? '' : 'max-lg:hidden'}`}>
            <Dashboard data={data} failed={failed} day={day ?? data?.today ?? ''} highlight={highlight} open={tab === 'agenda'} onDay={setDay} onRetry={() => void refresh()} />
          </div>
        </main>
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-3 text-sm text-muted">
        <span>Built by Aziz Rajhi</span>
        {LINKS.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noopener" className="inline-flex min-h-8 items-center font-medium text-text underline decoration-line-strong underline-offset-4 hover:text-accent-text">{label}</a>)}
      </footer>
      <StepsDrawer steps={steps} onClose={() => setSteps(null)} />
    </div>
  )
}
