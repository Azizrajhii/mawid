import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { CalendarDays, Info, LayoutDashboard, MessageSquare, PhoneCall, Settings, TriangleAlert, Users } from 'lucide-react'
import '../../clinic.css'
import { announce, useAnnouncement } from '../../announce'
import { prefetch } from '../../chunks'
import { useClinic } from '../../clinicStore'
import { DemoBanner } from '../../components/DemoBanner'
import { ThemeToggle } from '../../components/ThemeToggle'
import { Wordmark } from '../../components/Wordmark'
import { clock } from '../../format'
import { bump } from '../../motion'

const NAV = [
  { to: '/clinic', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/clinic/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/clinic/patients', label: 'Patients', Icon: Users },
  { to: '/clinic/callbacks', label: 'Call-backs', Icon: PhoneCall },
  { to: '/clinic/settings', label: 'Settings', Icon: Settings },
]

export function Shell() {
  const { data, failed } = useClinic()
  const open = data?.kpis.callbacks_open ?? 0
  const said = useAnnouncement()

  const lost = useRef(false)
  useEffect(() => {
    if (!data || failed === lost.current) return
    lost.current = failed
    announce(failed ? `Connection lost. Showing data from ${clock(data.now)}.` : 'The connection is back.')
  }, [failed, data])

  return (
    <div data-kind="app" className="clinic min-h-dvh">
      <DemoBanner />
      <div className="lg:flex">
        <aside className="clinic-side">
          <Wordmark className="px-3 text-2xl [&>span]:!text-band-accent" />
          <div className="px-3">
            <p className="font-semibold leading-snug">Clinique Dentaire Nour El Ain</p>
            <p className="text-2xs text-band-muted">Fictional clinic</p>
          </div>
          <p className="side-group">Clinic</p>
          <nav aria-label="Clinic" className="grid gap-1">
            {NAV.map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} end={to === '/clinic'} className="side-link">
                <Icon className="size-5" strokeWidth={1.75} aria-hidden /> <span>{label}{to.endsWith('callbacks') && open > 0 && <span className="sr-only"> {open} open</span>}</span>
                {to.endsWith('callbacks') && <Badge open={open} className="ms-auto" />}
              </NavLink>
            ))}
          </nav>
          <p className="side-group">This demo</p>
          <Link to="/how-it-works" {...prefetch('how')} className="side-link"><Info className="size-5" strokeWidth={1.75} aria-hidden /> How it works</Link>
          <Link to="/demo" {...prefetch('demo')} className="side-link mt-1"><MessageSquare className="size-5" strokeWidth={1.75} aria-hidden /> Try the booking demo</Link>
          <div className="mt-auto flex items-center justify-between gap-1 ps-3 pt-6 text-band-muted"><Live /><ThemeToggle className="text-band-text" /></div>
        </aside>
        <main id="content" tabIndex={-1} className="clinic-main outline-none"><Outlet /></main>
      </div>
      <nav aria-label="Clinic" className="tabbar">
        {NAV.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/clinic'} className="tab">
            <span className="tab-icon"><Icon className="size-5" strokeWidth={1.75} aria-hidden />{to.endsWith('callbacks') && <Badge open={open} className="absolute -top-1 start-7" />}</span>
            <span>{label}{to.endsWith('callbacks') && open > 0 && <span className="sr-only"> {open} open</span>}</span>
          </NavLink>
        ))}
      </nav>
      <p role="status" className="sr-only">{said}</p>
    </div>
  )
}

function Badge({ open, className }: { open: number; className: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const before = useRef<number | null>(null)
  useEffect(() => {
    if (before.current !== null && open > before.current && before.current > 0) bump(el.current)
    before.current = open || before.current
  }, [open])
  return <span ref={el} aria-hidden className={`grid h-5 min-w-6 place-items-center nav-badge rounded-full px-1.5 text-2xs font-semibold ${open ? '' : 'invisible'} ${className}`}>{open}</span>
}

function Live() {
  const { data, failed } = useClinic()
  if (!data) return <p className="min-h-5 text-2xs leading-tight" />
  return (
    <p data-live={failed ? 'lost' : 'on'} className={`flex min-h-5 items-center gap-2 text-2xs leading-tight ${failed ? 'font-semibold' : ''}`}>
      {failed ? <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden /> : <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />}
      {failed ? `Connection lost. Showing data from ${clock(data.now)}.` : `Live, updated ${clock(data.now)}`}
    </p>
  )
}

/** Every clinic page starts with this: its name, and on phones the two actions the sidebar holds on desktop. */
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-3 lg:mb-4 lg:flex lg:min-h-11 lg:items-center lg:justify-between lg:gap-6">
      <div className="flex flex-wrap items-center lg:contents">
        <h1 tabIndex={-1} className="type-display text-3xl">{title}</h1>
        <Link to="/how-it-works" aria-label="How it works" className="btn-icon ms-auto lg:hidden"><Info className="size-5" strokeWidth={1.75} aria-hidden /></Link>
        <ThemeToggle className="lg:hidden" />
      </div>
      <div className="text-text-muted lg:hidden"><Live /></div>
      {children}
    </header>
  )
}

export function LoadFailed({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 py-8">
      <p className="flex items-center gap-2 text-lg"><TriangleAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden /> {title}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Try again</button>
    </div>
  )
}
