import { Globe, MessageCircle, Store } from 'lucide-react'

/** How a visit was booked. Always shown with its name or icon, never by colour alone. */
export const CHANNELS = {
  web: { label: 'Web chat', Icon: Globe },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle },
  desk: { label: 'Front desk', Icon: Store },
}
export type ChannelId = keyof typeof CHANNELS
export const CHANNEL_IDS = Object.keys(CHANNELS) as ChannelId[]
