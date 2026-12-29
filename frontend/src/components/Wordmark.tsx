import { Link } from 'react-router'

export function Wordmark({ className = 'text-xl' }: { className?: string }) {
  return (
    <Link to="/" aria-label="Mawid, home" translate="no" className={`inline-flex min-h-11 items-center rounded-(--radius-control) font-[750] leading-none [font-stretch:75%] ${className}`}>
      mawid<span className="text-brand dark:text-primary">.</span>
    </Link>
  )
}
