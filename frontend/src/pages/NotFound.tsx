import { Link } from 'react-router'
import { prefetch } from '../chunks'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'

export function NotFound() {
  return (
    <>
      <MarketingHeader ctaShown={false} />
      <main id="content" tabIndex={-1} className="wrap section min-h-[60svh] outline-none">
        <div aria-hidden className="off-hours mb-8 h-(--size-lane) max-w-2xl rounded-(--radius-block) border border-border" />
        <h1 tabIndex={-1} className="type-display text-5xl">Page not found</h1>
        <p className="mt-4 text-lg text-text-muted">There is nothing at this address.</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link to="/demo" {...prefetch('demo')} className="btn btn-primary btn-lg">Try the live demo</Link>
          <Link to="/" className="link link-row">Go to the home page</Link>
        </div>
      </main>
      <MarketingFooter />
    </>
  )
}
