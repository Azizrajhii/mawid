import { FAMILIES } from '../data/evalFamilies'

export function FamilyLegend({ className = '' }: { className?: string }) {
  return (
    <ul className={`family-legend ${className}`}>
      {FAMILIES.map((f) => <li key={f.id} data-family={f.id}><span aria-hidden className="family-swatch" /><span>{f.label}</span> <b>{f.count}</b></li>)}
    </ul>
  )
}
