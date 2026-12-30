import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Menu } from 'lucide-react'
import { prefetch } from '../chunks'
import { ThemeToggle } from './ThemeToggle'
import { Wordmark } from './Wordmark'

const LINKS = [
  { to: '/how-it-works', label: 'How it works', chunk: 'how' },
  { to: '/evaluation', label: 'Evaluation', chunk: 'evaluation' },
  { to: '/clinic', label: 'Clinic dashboard', chunk: 'clinic' },
] as const

/** On a phone, `ctaShown` keeps the header's button out of the way while the page's own one is on screen. */
export function MarketingHeader({ ctaShown = true }: { ctaShown?: boolean }) {
  const { pathname } = useLocation()
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const top = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting))
    seen.observe(top.current!)
    return () => seen.disconnect()
  }, [])
  useEffect(() => {
    if (menu.current?.matches(':popover-open')) menu.current.hidePopover()
  }, [pathname])

  return (
    <>
      <div ref={top} aria-hidden className="absolute top-0 h-px w-px" />
      <header className={`sticky top-0 z-40 border-b bg-bg ${scrolled ? 'border-border' : 'border-transparent'}`}>
        <div className="wrap flex h-(--size-header) items-center gap-1 md:gap-6">
          <Wordmark className="text-xl md:text-[1.5rem]" />
          <nav aria-label="Main" className="ms-auto flex gap-6 text-[0.9375rem] max-md:hidden lg:gap-8">
            {LINKS.map(({ to, label, chunk }) => (
              <NavLink key={to} to={to} {...prefetch(chunk)} className={({ isActive }) => `inline-flex min-h-11 items-center underline-offset-8 hover:underline ${isActive ? 'underline decoration-2' : ''}`}>{label}</NavLink>
            ))}
          </nav>
          <Link to="/demo" {...prefetch('demo')} data-shown={ctaShown || undefined} className="header-cta btn btn-primary btn-sm whitespace-nowrap max-md:ms-auto max-[22.4375rem]:hidden">Try the live demo</Link>
          <ThemeToggle className="max-[22.4375rem]:ms-auto md:-ms-3" />
          <button type="button" popoverTarget="site-menu" aria-expanded={open} aria-label="Menu" className="btn-icon md:hidden"><Menu className="size-5" strokeWidth={1.75} aria-hidden /></button>
        </div>
      </header>
      <div ref={menu} id="site-menu" popover="auto" onToggle={(e) => setOpen(e.newState === 'open')} className="menu-pop inset-auto end-4 top-[3.75rem] m-0 w-56 rounded-(--radius-surface) bg-surface p-2 text-text shadow-(--shadow-float) md:hidden">
        <nav aria-label="Menu" className="grid">
          {LINKS.map(({ to, label }) => <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-12 items-center rounded-(--radius-control) px-3 text-base hover:bg-raised ${isActive ? 'font-semibold underline decoration-2 underline-offset-8' : ''}`}>{label}</NavLink>)}
        </nav>
      </div>
    </>
  )
}
