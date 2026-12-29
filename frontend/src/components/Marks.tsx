import { CHANNELS, type ChannelId } from '../channels'
import type { Visit } from '../api'

/** The channel in lists: icon in its colour, and its name. */
export function ChannelMark({ channel, short }: { channel: ChannelId; short?: boolean }) {
  const { label, Icon } = CHANNELS[channel]
  return <span data-channel={channel} className="type-dense inline-flex items-center gap-1.5 whitespace-nowrap"><Icon className="size-4 shrink-0 text-(--edge)" strokeWidth={1.75} aria-hidden /><span className={short ? 'max-md:sr-only' : ''}>{label}</span></span>
}
export const YoursTag = () => <span className="own tag">Yours</span>
export function StatusTag({ visit, fresh }: { visit: Visit; fresh?: boolean }) {
  if (visit.status === 'cancelled') return <span className="tag text-text-muted shadow-[inset_0_0_0_1px_var(--color-border-strong)]">Cancelled</span>
  if (fresh) return <span className="tag bg-primary-soft text-on-primary-soft">New</span>
  if (visit.moves.length) return <span className="tag bg-desk-fill text-desk-ink">Moved</span>
  return null
}
