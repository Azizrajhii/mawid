import { CODE, PORTFOLIO, UPWORK } from '../links'
import { ExternalLink } from './ExternalLink'

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-bg text-xs text-text-muted">
      <div className="wrap flex flex-col gap-x-8 gap-y-2 py-8 lg:flex-row lg:items-center">
        <p className="whitespace-nowrap font-semibold text-text">Built by Aziz Rajhi</p>
        <ul className="flex flex-wrap gap-x-6">
          {[['Portfolio', PORTFOLIO], ['Upwork', UPWORK], ['Code', CODE]].map(([label, href]) => <li key={label}><ExternalLink href={href}>{label}</ExternalLink></li>)}
        </ul>
        <p className="lg:ms-auto">A demo with a fictional clinic. Not a medical service.</p>
      </div>
    </footer>
  )
}
