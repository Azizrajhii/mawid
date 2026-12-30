import { Link } from 'react-router'
import type { DashboardData } from '../api'
import { closedOn, closedText } from '../calendar'
import { count, dayDate, dayNumber, longDate, shortName, weekdayShort } from '../format'
import { at, LaneBase } from './Lane'

/** Six days by three practitioners, in the same directions as the day view, so the week fits a phone. */
export function WeekGrid({ data, days, known }: { data: Pick<DashboardData, 'today' | 'practitioners' | 'appointments'>; days: string[]; known: boolean }) {
  return (
    <div className="week-frame"><table className="week-grid">
      <thead>
        <tr><th scope="col"><span className="sr-only">Day</span></th>{data.practitioners.map((p) => <th key={p.id} scope="col"><span className="md:hidden">{shortName(p.name)}</span><span className="max-md:hidden">{p.name}</span></th>)}</tr>
      </thead>
      <tbody>
        {days.map((day) => {
          const closed = closedOn(day)
          return (
            <tr key={day}>
              <th scope="row" aria-current={day === data.today ? 'date' : undefined}><span className="block text-2xs font-normal md:text-xs">{weekdayShort(day)}</span><span className="type-time text-xl md:text-2xl">{dayNumber(day)}</span><span className="sr-only">{dayDate(day)}</span></th>
              {closed ? <td colSpan={3} className="off-hours px-4 font-semibold">{closedText(closed)}</td> : data.practitioners.map((p) => {
                const windows = p.windows[day]
                if (known && !windows?.length) return <td key={p.id} className="off-hours type-dense !px-2.5 text-2xs md:text-xs">Off</td>
                const visits = known ? data.appointments.filter((v) => v.date === day && v.practitioner_id === p.id) : []
                const own = visits.filter((v) => v.mine)
                return (
                  <td key={p.id}>
                    <Link to={`/clinic/agenda?day=${day}&with=${p.id}`} preventScrollReset aria-label={`${longDate(day)}, ${p.name}${known ? `, ${count(visits.length, 'visit')}` : ''}${own.length ? `, yours at ${own.map((v) => v.start).join(', ')}` : ''}`} className="week-cell">
                      <span className="lane block h-6 md:h-10">
                        {known && <LaneBase windows={windows} />}
                        {visits.map((v) => <span key={v.ref} data-channel={v.channel} data-mine={v.mine ? '' : undefined} className={`visit absolute inset-y-0 !min-w-[3px] !rounded-[3px] data-mine:z-10 data-mine:!min-w-2`} style={at(v.start, v.end)} />)}
                      </span>
                      <span className="type-dense mt-1 flex justify-between gap-1 text-2xs leading-4 md:text-xs"><span>{known ? count(visits.length, 'visit') : ' '}</span>{own[0] && <b className="text-own-ink">{own[0].start}</b>}</span>
                    </Link>
                  </td>
                )
              })}
            </tr>
          )
        })}
      </tbody>
    </table></div>
  )
}
