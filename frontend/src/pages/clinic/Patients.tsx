import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Search, X } from 'lucide-react'
import { announce } from '../../announce'
import { ApiError, fetchPatient, fetchPatients, type Patient, type Visit } from '../../api'
import { CHANNEL_IDS, CHANNELS } from '../../channels'
import { ChannelMark, StatusTag, YoursTag } from '../../components/Marks'
import { Sheet } from '../../components/Sheet'
import { VisitHistory } from '../../components/VisitHistory'
import { count, fullDate, shortDate } from '../../format'
import { useSheet } from '../../useSheet'
import { LoadFailed, PageHead } from './Shell'

const PAGE = 50
const SHOW: Record<string, { label: string; test: (p: Patient) => boolean }> = {
  all: { label: 'Everyone', test: () => true },
  next: { label: 'Has a next visit', test: (p) => p.next !== null },
  returning: { label: 'Returning', test: (p) => p.visits >= 2 },
  cancelled: { label: 'Has cancelled', test: (p) => p.cancelled > 0 },
}
/** Case, accents, spaces and mask dots do not matter: "sd" finds "S••• D•••". */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f\s•]/g, '').toLowerCase()

export function Patients() {
  const [params, setParams] = useSearchParams()
  const [all, setAll] = useState<Patient[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const sheet = useSheet('patient')
  const rows = useRef<HTMLTableSectionElement>(null)

  const load = useCallback(() => {
    setFailed(false)
    fetchPatients().then((r) => setAll(r.patients), () => setFailed(true))
  }, [])
  useEffect(load, [load])

  const q = params.get('q') ?? ''
  const show = params.get('show') ?? 'all'
  const channel = params.get('channel') ?? 'all'
  const filter = (key: string, value: string) => {
    setLimit(PAGE)
    setParams((p) => { if (value && value !== 'all') p.set(key, value); else p.delete(key); return p }, { replace: true, preventScrollReset: true })
  }
  const clear = () => setParams({}, { replace: true, preventScrollReset: true })
  const search = useRef<HTMLInputElement>(null)

  const found = useMemo(() => {
    const words = fold(q)
    return (all ?? []).filter((p) => (SHOW[show] ?? SHOW.all).test(p) && (channel === 'all' || p.channel === channel) && (!words || fold(`${p.ref} ${p.name}|${p.last?.service ?? ''}|${p.next?.service ?? ''}`).includes(words)))
  }, [all, q, show, channel])
  const total = all?.length ?? 0
  const filtered = !!q || show !== 'all' || channel !== 'all'
  const line = !all ? '' : filtered ? `${found.length} of ${count(total, 'patient')}` : count(total, 'patient')

  const before = useRef('')
  useEffect(() => {
    if (!line) return
    if (!before.current) return void (before.current = line)
    const timer = setTimeout(() => announce(line), 300)
    return () => clearTimeout(timer)
  }, [line])

  function more() {
    const next = limit
    setLimit(limit + PAGE)
    if (next + PAGE >= found.length) requestAnimationFrame(() => rows.current?.querySelectorAll<HTMLElement>('.row-target')[next]?.focus())
  }

  return (
    <>
      <PageHead title="Patients" />
      <p className="mb-4 text-text-muted">Names and phones are masked on this public demo, except on your own booking.</p>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute start-3 top-3.5 size-5 text-text-muted" strokeWidth={1.75} aria-hidden />
          <input ref={search} type="search" value={q} onChange={(e) => filter('q', e.target.value)} aria-label="Search patients" placeholder="Reference, initials or treatment" className="field !px-11 [&::-webkit-search-cancel-button]:hidden" />
          {q && <button type="button" className="btn-icon absolute end-0.5 top-0.5" aria-label="Clear search" onClick={() => { filter('q', ''); search.current?.focus() }}><X className="size-5" strokeWidth={1.75} aria-hidden /></button>}
        </div>
        <Select label="Show" value={show} onChange={(v) => filter('show', v)} options={Object.entries(SHOW).map(([k, o]) => [k, o.label])} />
        <Select label="Channel" value={channel} onChange={(v) => filter('channel', v)} options={[['all', 'All'], ...CHANNEL_IDS.map((id): [string, string] => [id, CHANNELS[id].label])]} />
      </div>
      <p className="my-3 min-h-5 text-text-muted">{line || (!failed && <span className="sr-only">Loading patients</span>)}</p>

      {failed ? <LoadFailed title="The patient list could not be loaded" onRetry={load} /> : all && !found.length ? (
        <div className="flex flex-col items-start gap-3 border-t border-border py-8">
          <h2 className="text-lg font-semibold">{total ? 'No patient matches' : 'No patients yet'}</h2>
          {total ? <><p>Active filters: {[q && `"${q}"`, show !== 'all' && SHOW[show]?.label, channel !== 'all' && CHANNELS[channel as keyof typeof CHANNELS]?.label].filter(Boolean).join(', ')}</p><button type="button" className="btn btn-secondary btn-sm" onClick={() => { clear(); search.current?.focus() }}>Clear search</button></> : <Link to="/demo" className="link link-row">Make a booking</Link>}
        </div>
      ) : (
        <>
          <div className="panel"><table className="table">
            <colgroup><col className="w-[42%] lg:w-[22%]" /><col className="max-lg:hidden" /><col className="max-lg:hidden" /><col className="w-[36%] lg:w-[18%]" /><col className="max-lg:hidden" /><col className="w-[22%] lg:w-[10%]" /></colgroup>
            <thead><tr><th scope="col">Patient</th><th scope="col" className="max-lg:hidden">Phone</th><th scope="col" className="max-lg:hidden">Last visit</th><th scope="col">Next visit</th><th scope="col" className="max-lg:hidden">Channel</th><th scope="col" className="num">Visits</th></tr></thead>
            <tbody ref={rows}>
              {all ? found.slice(0, limit).map((p) => (
                <tr key={p.ref} data-testid="patient-row" className={`row-link h-14 leading-snug ${p.mine ? 'row-own' : ''}`}>
                  <td><button type="button" onClick={() => sheet.open(p.ref)} aria-label={`${p.ref}, ${p.name}`} className="row-target font-semibold underline decoration-border-strong underline-offset-3">{p.ref}</button><span className="flex flex-wrap items-center gap-x-2"><span className="truncate text-text-muted">{p.name}</span>{p.mine && <YoursTag />}</span></td>
                  <td className="max-lg:hidden">{p.phone}</td>
                  <td className="max-lg:hidden">{p.last ? <When at={p.last} /> : <span className="text-text-muted">None</span>}</td>
                  <td>{p.next ? <When at={p.next} /> : <span className="text-text-muted">None</span>}</td>
                  <td className="max-lg:hidden"><ChannelMark channel={p.channel} /></td>
                  <td className="num type-time text-xl">{p.visits}</td>
                </tr>
              )) : Array.from({ length: 8 }, (_, i) => <tr key={i}><td className="h-14" /><td className="max-lg:hidden" /><td className="max-lg:hidden" /><td /><td className="max-lg:hidden" /><td /></tr>)}
            </tbody>
          </table></div>
          {found.length > limit && <button type="button" className="btn btn-secondary btn-sm mt-4 max-md:w-full" onClick={more}>Show 50 more</button>}
        </>
      )}
      <PatientSheet patient={sheet.value} onClose={sheet.close} />
    </>
  )
}

function When({ at }: { at: { date: string; start: string; service: string } }) {
  return <><span className="block">{shortDate(at.date)}, <b className="whitespace-nowrap">{at.start}</b></span><span className="block truncate text-text-muted max-lg:hidden">{at.service}</span></>
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="field truncate !text-base max-lg:!text-lg">
      {options.map(([id, text]) => <option key={id} value={id}>{id === 'all' ? `${label}: ${text}` : text}</option>)}
    </select>
  )
}

function PatientSheet({ patient, onClose }: { patient: string | null; onClose: () => void }) {
  const [ref, setRef] = useState(patient)
  const [answer, setAnswer] = useState<{ ref: string; patient?: Patient; visits?: Visit[]; error?: 'gone' | 'failed' } | null>(null)
  if (patient && patient !== ref) setRef(patient)

  const load = useCallback((wanted: string) => {
    setAnswer(null)
    fetchPatient(wanted).then((r) => setAnswer({ ref: wanted, ...r }), (e) => setAnswer({ ref: wanted, error: e instanceof ApiError && e.status === 404 ? 'gone' : 'failed' }))
  }, [])
  useEffect(() => { if (patient) load(patient) }, [patient, load])

  const a = answer?.ref === ref ? answer : null
  return (
    <Sheet open={patient !== null} onClose={onClose} title={ref ?? ''}>
      {!a ? <p>Loading visits</p> : a.error === 'gone' ? <p>This patient was cleared by the nightly reset.</p> : !a.patient || !a.visits ? (
        <div className="flex flex-col items-start gap-3"><p>The visits could not be loaded.</p><button type="button" className="btn btn-secondary btn-sm" onClick={() => load(a.ref)}>Try again</button></div>
      ) : (
        <>
          <p className="flex items-center gap-2 text-lg font-semibold">{a.patient.name}{a.patient.mine && <YoursTag />}</p>
          <p className="text-text-muted">{a.patient.phone}</p>
          <p className="mt-2">{count(a.patient.visits, 'visit')}{a.patient.cancelled > 0 && `, ${count(a.patient.cancelled, 'cancellation')}`}</p>
          <h3 className="mb-1 mt-6 text-lg font-semibold">All visits, newest first</h3>
          <ol>
            {a.visits.map((v) => (
              <li key={v.ref} className="border-t border-border py-4">
                <p className="flex flex-wrap items-baseline gap-x-3"><span className={`type-time text-3xl ${v.status === 'cancelled' ? 'text-text-muted line-through' : ''}`}>{v.start}</span><span>{fullDate(v.date)}</span></p>
                <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold">{v.service} <StatusTag visit={v} /></p>
                <div className="mt-3"><VisitHistory visit={v} /></div>
                {v.status === 'booked' && <Link to={`/clinic/agenda?day=${v.date}&visit=${v.ref}`} className="link link-row">Open in the agenda</Link>}
              </li>
            ))}
          </ol>
        </>
      )}
    </Sheet>
  )
}
