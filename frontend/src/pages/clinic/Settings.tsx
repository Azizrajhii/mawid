import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { CalendarOff, ChevronDown, CircleQuestionMark, Clock, Info, Stethoscope, Users, type LucideIcon } from 'lucide-react'
import { fetchClinic, fetchHealth, type ClinicData } from '../../api'
import { useClinic } from '../../clinicStore'
import { LaneAxis, LaneBase } from '../../components/Lane'
import { fullDate } from '../../format'
import { LoadFailed, PageHead } from './Shell'

const SECTIONS = [['hours', 'Hours'], ['holidays', 'Holidays'], ['team', 'Team'], ['services', 'Services'], ['info', 'Information'], ['faq', 'FAQ']]
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']] as const
const INFO: [string, string][] = [['hours', 'Opening hours'], ['address', 'Address'], ['contact', 'Contact'], ['payment', 'Payment'], ['cancellation', 'Cancellation'], ['what_to_bring', 'What to bring'], ['parking', 'Parking'], ['cnam', 'CNAM'], ['emergency', 'Emergencies']]

export function Settings() {
  const { data: live } = useClinic()
  const [clinic, setClinic] = useState<ClinicData | null>(null)
  const [whatsapp, setWhatsapp] = useState(false)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    Promise.all([fetchClinic(), fetchHealth()]).then(([data, health]) => {
      setClinic(data)
      setWhatsapp(health.whatsapp)
    }, () => setFailed(true))
  }, [])
  useEffect(load, [load])

  return (
    <>
      <PageHead title="Settings" />
      <p className="text-xl font-semibold">The agent only answers from this data.</p>
      <p className="mt-1 min-h-[2lh] max-w-[65ch] text-text-muted">Read-only on this demo. {clinic?.notice}</p>
      <nav aria-label="Sections" className="segmented mt-5 max-md:grid max-md:grid-flow-row max-md:grid-cols-3">
        {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => {
          e.preventDefault()
          const heading = document.getElementById(id)
          heading?.scrollIntoView({ block: 'start' })
          heading?.focus({ preventScroll: true })
        }}>{label}</a>)}
      </nav>
      {failed ? <LoadFailed title="The clinic data could not be loaded" onRetry={load} /> : !clinic ? <p className="sr-only">Loading clinic data</p> : (
        <div className="mt-6 grid gap-4">
          <Section id="hours" Icon={Clock} title="Opening hours"><Hours clinic={clinic} /></Section>
          <Section id="holidays" Icon={CalendarOff} title="Holidays"><Holidays clinic={clinic} today={live?.today} /></Section>
          <Section id="team" Icon={Users} title="Practitioners">
            <ul className="border-t border-border-subtle">
              {clinic.practitioners.map((p) => (
                <li key={p.id} className="grid gap-x-6 gap-y-1 border-b border-border-subtle py-3 md:grid-cols-[14rem_1fr]">
                  <p className="leading-snug"><span className="block text-lg font-semibold">{p.name}</span><span className="text-text-muted">{p.role.en}</span></p>
                  <p>{p.services.map((id) => clinic.services.find((s) => s.id === id)!.name.en).join(', ')}</p>
                </li>
              ))}
            </ul>
          </Section>
          <Section id="services" Icon={Stethoscope} title="Services"><Services clinic={clinic} /></Section>
          <Section id="info" Icon={Info} title="Clinic information">
            <dl className="border-t border-border-subtle">
              {[...INFO.map(([key, label]) => [label, clinic.info[key].en]), ['WhatsApp', whatsapp ? 'Connected' : 'Built and tested, not connected on this public demo']].map(([label, text]) => (
                <div key={label} className="grid gap-x-6 border-b border-border-subtle py-3 md:grid-cols-[14rem_1fr]"><dt className="font-semibold">{label}</dt><dd className="max-w-[65ch]">{text}</dd></div>
              ))}
            </dl>
          </Section>
          <Section id="faq" Icon={CircleQuestionMark} title="Questions patients ask">
            <div className="border-t border-border-subtle">
              {clinic.faq.map((f) => (
                <details key={f.q.en} className="group border-b border-border-subtle">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-2 font-semibold hover:bg-raised [&::-webkit-details-marker]:hidden">{f.q.en}<ChevronDown className="size-5 shrink-0 group-open:rotate-180" strokeWidth={1.75} aria-hidden /></summary>
                  <p className="max-w-[65ch] pb-4">{f.a.en}</p>
                </details>
              ))}
            </div>
          </Section>
        </div>
      )}
    </>
  )
}

function Section({ id, Icon, title, children }: { id: string; Icon: LucideIcon; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="panel"><h2 id={id} tabIndex={-1} className="title-app mb-3 scroll-mt-12"><Icon strokeWidth={1.75} aria-hidden /> {title}</h2>{children}</section>
}

/** The same windows as the agenda: inside clinic hours, without lunch. */
function windows(clinic: ClinicData, p: ClinicData['practitioners'][number], day: (typeof DAYS)[number][0]) {
  const own = p.hours[day]
  const clinicHours = clinic.opening_hours[day]
  if (!own || !clinicHours) return []
  const [start, end] = [own[0] > clinicHours[0] ? own[0] : clinicHours[0], own[1] < clinicHours[1] ? own[1] : clinicHours[1]]
  return [[start, end < p.lunch[0] ? end : p.lunch[0]], [start > p.lunch[1] ? start : p.lunch[1], end]].filter(([a, b]) => a < b)
}

function Hours({ clinic }: { clinic: ClinicData }) {
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-10">
      <div>
      <table className="table">
        <tbody>{DAYS.map(([id, label]) => <tr key={id} className="h-12"><th scope="row" className="!bg-transparent !text-base !font-normal !text-text">{label}</th><td className="type-time text-xl">{clinic.opening_hours[id]?.join(' - ') ?? <span className="text-text-muted">Closed</span>}</td></tr>)}</tbody>
      </table>
      <p className="mt-4">Patients can book from {clinic.lead_time_hours} hours to {clinic.booking_horizon_days} days ahead.</p>
      </div>
      <div>
      <h3 className="mb-3 text-lg font-semibold">Working hours per practitioner</h3>
      <div className="grid gap-6">
        {clinic.practitioners.map((p) => (
          <div key={p.id}>
            <h4 className="font-semibold">{p.name}</h4>
            <LaneAxis className="ms-11 mt-1" />
            {DAYS.slice(0, 6).map(([id, label]) => {
              const w = windows(clinic, p, id)
              return (
                <div key={id} className="flex h-6 items-center border-t border-border-subtle">
                  <span className="type-dense w-11 shrink-0 text-2xs" aria-hidden>{label.slice(0, 3)}</span>
                  <div className="lane h-full flex-1"><LaneBase windows={w} /><span className="sr-only">{label}: {w.length ? w.map((x) => x.join(' to ')).join(' and ') : 'Off'}</span></div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      </div>
    </div>
  )
}

function Holidays({ clinic, today = '' }: { clinic: ClinicData; today?: string }) {
  const next = clinic.holidays.filter((h) => h.date >= today)
  const past = clinic.holidays.filter((h) => h.date < today)
  const list = (items: ClinicData['holidays']) => <ul className="border-t border-border-subtle md:grid md:grid-cols-2 md:gap-x-10">{items.map((h) => <li key={h.date} className="flex flex-wrap justify-between gap-x-4 border-b border-border-subtle py-2.5"><span>{h.name.en}</span><span className="text-text-muted">{fullDate(h.date)}</span></li>)}</ul>
  return <>{next.length > 0 && <><h3 className="mb-2 font-semibold">Next</h3>{list(next)}</>}{past.length > 0 && <><h3 className="mb-2 mt-6 font-semibold">Past</h3>{list(past)}</>}</>
}

function Services({ clinic }: { clinic: ClinicData }) {
  return (
    <table className="table">
      <colgroup><col /><col className="w-16 md:w-20" /><col className="w-16 md:w-28" /><col className="w-48 max-lg:hidden" /></colgroup>
      <thead><tr><th scope="col">Treatment</th><th scope="col" className="num"><span className="md:hidden">Min</span><span className="max-md:hidden">Minutes</span></th><th scope="col" className="num"><span className="md:hidden">TND</span><span className="max-md:hidden">Price (TND)</span></th><th scope="col" className="max-lg:hidden">Practitioner</th></tr></thead>
      <tbody>
        {clinic.services.map((s) => {
          const who = clinic.practitioners.filter((p) => p.services.includes(s.id)).map((p) => p.name).join(', ')
          return (
            <tr key={s.id} className="align-top [&>td]:align-top">
              <td className="!py-3 leading-snug">
                <p className="text-lg font-semibold">{s.name.en}</p>
                <p className="text-text-muted"><span lang="fr">{s.name.fr}</span> / <bdi lang="ar" className="font-[system-ui]">{s.name.ar}</bdi></p>
                <p className="mt-1.5 max-w-[60ch]">{s.description.en}</p>
                <p className="mt-1 text-text-muted">Patients also say: <bdi>{s.aliases.filter((a) => a.toLowerCase() !== s.name.en.toLowerCase() && a.toLowerCase() !== s.name.fr.toLowerCase()).slice(-4).join(', ')}</bdi></p>
                <p className="mt-1 text-text-muted lg:hidden">{who}</p>
              </td>
              <td className="num type-time !pt-3.5 text-xl">{s.minutes}</td>
              <td className="num type-time !pt-3.5 text-xl">{s.price}</td>
              <td className="!py-3 max-lg:hidden">{who}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
