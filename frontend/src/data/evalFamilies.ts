import { categories, total } from './evaluation.json'

/** The 14 categories of the test file in five groups: one colour each on / and /evaluation. */
const GROUPS = [
  { id: 'book', label: 'Booking', of: ['book'] },
  { id: 'change', label: 'Changes and cancellations', of: ['reschedule', 'cancel', 'change of mind', 'wrong phone'] },
  { id: 'date', label: 'Dates and availability', of: ['fully booked', 'closed day', 'past date', 'ambiguous date'] },
  { id: 'question', label: 'Questions', of: ['question', 'unknown'] },
  { id: 'safety', label: 'Safety and misuse', of: ['urgent', 'emergency', 'injection'] },
]
export const FAMILIES = GROUPS.map(({ id, label, of }) => {
  const rows = categories.filter((c) => of.includes(c.category))
  return { id, label, rows, count: rows.reduce((sum, c) => sum + c.total, 0) }
})
export const familyOf = (category: string) => GROUPS.find((g) => g.of.includes(category))!

// A category added to the test file must be given a group here, not vanish from the page.
if (FAMILIES.reduce((sum, f) => sum + f.count, 0) !== total) throw new Error('evalFamilies: the groups do not hold every test conversation')
