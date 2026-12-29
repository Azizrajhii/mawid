import type { ReactNode } from 'react'

/** A section of a text page: title in the left column, content in the right one. */
export function Part({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-border">
      <div className="wrap section grid gap-x-6 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-4"><h2 id={id} className="type-display text-4xl">{title}</h2>{aside}</div>
        <div className="min-w-0 lg:col-span-8">{children}</div>
      </div>
    </section>
  )
}
