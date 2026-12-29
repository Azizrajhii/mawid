/** A practitioner's initials: "Dr Amel Zitouna" gives AZ. */
export function Doctor({ name, tint = 'bg-accent-soft text-accent-text' }: { name: string; tint?: string }) {
  const initials = name.split(' ').slice(1).map((part) => part[0]).join('')
  return <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-[9px] text-xs font-extrabold ${tint}`}>{initials}</span>
}
