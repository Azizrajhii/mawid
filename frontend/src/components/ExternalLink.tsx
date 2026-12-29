import type { ReactNode } from 'react'
import { ExternalLink as Icon } from 'lucide-react'

export function ExternalLink({ href, children, className = 'link' }: { href: string; children: ReactNode; className?: string }) {
  return <a href={href} target="_blank" rel="noopener" className={`link-row ${className}`}>{children}<Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden /><span className="sr-only">, opens in a new tab</span></a>
}
