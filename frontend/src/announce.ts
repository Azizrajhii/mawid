import { useSyncExternalStore } from 'react'

let text = ''
const listeners = new Set<() => void>()
/** Says one sentence in the page's only status region. */
export function announce(next: string) {
  text = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) text = '' // a new page starts silent
  }
}
export const useAnnouncement = () => useSyncExternalStore(subscribe, () => text)
