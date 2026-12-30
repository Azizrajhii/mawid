import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { CHANNEL_IDS, CHANNELS, type ChannelId } from '../channels'
import type { Visit } from '../api'
import { shortService } from '../format'

/** The channel in lists: its block colour with the icon, and its name. */
export function ChannelMark({ channel, short }: { channel: ChannelId; short?: boolean }) {
  const { label, Icon } = CHANNELS[channel]
  return <span data-channel={channel} className="chip"><span aria-hidden className="chip-icon"><Icon className="size-4" strokeWidth={1.75} /></span><span className={short ? 'max-md:sr-only' : ''}>{label}</span></span>
}
export function Legend({ yours, className = '' }: { yours?: boolean; className?: string }) {
  return (
    <ul aria-label="Booking channel" className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      {CHANNEL_IDS.map((id) => <li key={id} className="inline-flex"><ChannelMark channel={id} /></li>)}
      {yours && <li className="chip"><span aria-hidden className="own chip-icon" />Your booking</li>}
    </ul>
  )
}
/** What a block says, as far as it has room (components.css). The full sentence is the block's accessible text. */
export function VisitLabel({ start, service, name, channel }: { start: string; service: string; name?: string; channel?: ChannelId }) {
  const Icon = channel && CHANNELS[channel].Icon
  return (
    <span aria-hidden className="visit-label">
      <span className="visit-time"><b>{start}</b>{Icon && <Icon strokeWidth={1.75} />}</span>
      <span className="visit-service"><span className="full">{service}</span><span className="short">{shortService(service)}</span></span>
      {name && <span className="visit-name">{name}</span>}
    </span>
  )
}
export function AppTitle({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return <h2 className="title-app"><Icon strokeWidth={1.75} aria-hidden /> <span className="min-w-0">{children}</span></h2>
}
export const YoursTag = () => <span className="own tag">Yours</span>
export function StatusTag({ visit, fresh }: { visit: Visit; fresh?: boolean }) {
  if (visit.status === 'cancelled') return <span className="tag text-text-muted shadow-[inset_0_0_0_1px_var(--color-border-strong)]">Cancelled</span>
  if (fresh) return <span className="tag bg-primary-soft text-on-primary-soft">New</span>
  if (visit.moves.length) return <span className="tag bg-raised text-text">Moved</span>
  return null
}
