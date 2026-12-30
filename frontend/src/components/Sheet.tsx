import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** A native dialog: focus trap, Escape and focus return come with it. Right panel, or bottom sheet on phones. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const el = dialog.current!
    const root = document.documentElement
    if (open && !el.open) {
      // The sheet locks the page scroll (components.css): a page with a scrollbar keeps its width.
      if (innerWidth > root.clientWidth) root.style.setProperty('scrollbar-gutter', 'stable')
      el.showModal()
      heading.current?.focus({ preventScroll: true })
    } else if (!open && el.open) el.close()
    return () => void root.style.removeProperty('scrollbar-gutter')
  }, [open])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === dialog.current && onClose()}
      onClose={() => {
        // The opener may be gone (deep link, live update): never leave the focus nowhere.
        if (document.activeElement === document.body || !document.activeElement) document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
        if (open) onClose()
      }}
    >
      <div className="sticky top-0 z-10 flex min-h-14 items-center justify-between gap-4 border-b border-border bg-surface ps-4 pe-2 md:ps-6 md:pe-4">
        <h2 ref={heading} id="sheet-title" tabIndex={-1} className="text-xl font-semibold leading-tight">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-icon"><X className="size-5" strokeWidth={1.75} aria-hidden /></button>
      </div>
      <div className="px-4 pb-8 pt-4 md:px-6 md:pt-6">{children}</div>
    </dialog>
  )
}
