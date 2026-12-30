import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus } from 'lucide-react'
import type { Practitioner, Visit } from '../api'
import { fullDate, minutes } from '../format'
import { ChannelMark, YoursTag } from './Marks'
import { Sheet } from './Sheet'
import { VisitHistory } from './VisitHistory'

export function VisitSheet({ visit, practitioners, onClose }: { visit: Visit | undefined; practitioners: Practitioner[]; onClose: () => void }) {
  const [shown, setShown] = useState(visit)
  if (visit && visit !== shown) setShown(visit) // the last visit stays readable while the sheet slides away
  const v = visit ?? shown
  return (
    <Sheet open={!!visit} onClose={onClose} title="Visit details">
      {v && (
        <>
          <p className="flex items-center gap-3"><span className={`type-time text-5xl ${v.status === 'cancelled' ? 'text-text-muted line-through' : ''}`}>{v.start}</span>{v.mine && <YoursTag />}</p>
          <p className="mt-1 text-lg">{fullDate(v.date)}</p>
          <p className="mt-4 text-xl font-semibold leading-tight">{v.service}</p>
          <p className="text-text-muted">{minutes(v.end) - minutes(v.start)} min, {v.price} TND</p>
          <dl className="mt-5 grid grid-cols-[7rem_1fr] [&>*]:border-t [&>*]:border-border [&>*]:py-2.5 [&>dt]:text-text-muted">
            <dt>Practitioner</dt><dd>{practitioners.find((p) => p.id === v.practitioner_id)?.name}</dd>
            <dt>Booked by</dt><dd><ChannelMark channel={v.channel} /></dd>
            <dt>Patient</dt><dd><Link to={`/clinic/patients?patient=${v.patient_ref}`} className="link link-row -my-3 break-words">{v.patient}, {v.patient_ref}</Link></dd>
            <dt>Status</dt><dd>{v.status === 'booked' ? 'Booked' : 'Cancelled'}</dd>
          </dl>
          <h3 className="mb-3 mt-6 text-lg font-semibold">History</h3>
          <VisitHistory visit={v} />
          {v.id && v.status === 'booked' && (
            <div className="mt-8 flex flex-wrap gap-2">
              <a className="btn btn-secondary btn-sm" href={`/api/appointments/${v.id}.ics`} download="appointment.ics"><CalendarPlus className="size-5" strokeWidth={1.75} aria-hidden /> Add to calendar</a>
              <Link to="/demo" className="btn btn-ghost btn-sm">Change it in the chat</Link>
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}
