export function DemoBanner() {
  return (
    <p role="note" className="type-dense sticky top-0 z-30 flex h-(--size-banner) items-center justify-center whitespace-nowrap bg-demo-fill px-4 text-2xs font-semibold text-demo-ink">
      <span className="text-[min(1em,4vw)] md:hidden">Demo: fictional clinic, no real data, wiped nightly</span>
      <span className="max-md:hidden">Demo with a fictional clinic. Don't enter real personal data. Bookings are wiped every night.</span>
    </p>
  )
}
