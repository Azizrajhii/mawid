import { useEffect, useRef } from 'react'
import { Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router'
import { RefreshCw } from 'lucide-react'
import type { PageMeta } from './routes'
import { MarketingHeader } from './components/MarketingHeader'

export function RootLayout() {
  const { pathname } = useLocation()
  const { title, description } = (useMatches().at(-1)?.handle ?? {}) as Partial<PageMeta>
  const previous = useRef(pathname)

  useEffect(() => {
    if (title) document.title = title
    if (description) document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = description
  }, [title, description])

  // A new page starts at its heading. A changed query (drawer, filter, day) is the same page.
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <>
      <a href="#content" className="skip" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus() }}>Skip to content</a>
      <Outlet />
      <ScrollRestoration />
    </>
  )
}

/** A page's code did not arrive (offline, or an old tab after a deploy), or it crashed. */
export function LoadError() {
  return (
    <>
      <MarketingHeader />
      <main id="content" tabIndex={-1} className="wrap section outline-none">
        <h1 tabIndex={-1} className="type-display text-4xl">This page could not be loaded</h1>
        <p className="mt-4 text-text-muted">Check your connection, then reload the page.</p>
        <button className="btn btn-primary mt-8" onClick={() => location.reload()}><RefreshCw className="size-5" aria-hidden /> Reload</button>
      </main>
    </>
  )
}
