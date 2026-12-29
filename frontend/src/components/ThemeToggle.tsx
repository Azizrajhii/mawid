import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

const root = document.documentElement
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function toggle() {
  const dark = root.classList.toggle('dark')
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = getComputedStyle(root).getPropertyValue('--color-bg').trim()
  try {
    localStorage.setItem('mawid-theme', dark ? 'dark' : 'light')
  } catch { /* storage blocked: the choice lasts as long as the page */ }
  listeners.forEach((listener) => listener())
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, () => root.classList.contains('dark'))
  const Icon = dark ? Sun : Moon
  return <button type="button" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} className={`btn-icon ${className}`}><Icon className="size-5" strokeWidth={1.75} aria-hidden /></button>
}
