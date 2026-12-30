import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ArrowRightLeft, Send, Check, Clock, HeartPulse, Languages, MessageCircle, type LucideIcon } from 'lucide-react'
import '../landing.css'
import { opening_hours } from '../../../backend/data/clinic.json'
import type { ChannelId } from '../channels'
import { prefetch } from '../chunks'
import { FAMILIES } from '../data/evalFamilies'
import { changes, confirmed, double, firstPassed, invented, passed, total } from '../data/evaluation.json'
import scene from '../data/hero-scene.json'
import { longDate, minutes, shortName } from '../format'
import { FamilyLegend } from '../components/FamilyLegend'
import { FinalCta } from '../components/FinalCta'
import { HeroScene } from '../components/HeroScene'
import { at, LaneAxis, LaneBase } from '../components/Lane'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
import { VisitLabel } from '../components/Marks'
import { RulesTable } from '../components/RulesTable'

const own = scene.visits.find((v) => v.mine)!
const doctor = scene.practitioners.find((p) => p.id === own.practitioner_id)!
const weekHours = 7 * 24
const openHours = Object.values(opening_hours).reduce((sum, [start, end]) => sum + (minutes(end) - minutes(start)) / 60, 0)

export function Landing() {
  const cta = useRef<HTMLAnchorElement>(null)
  const [ctaVisible, setCtaVisible] = useState(true)
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setCtaVisible(entry.isIntersecting), { rootMargin: '-56px 0px 0px' })
    seen.observe(cta.current!)
    return () => seen.disconnect()
  }, [])
  return (
    <>
      <MarketingHeader ctaShown={!ctaVisible} />
      <main id="content" tabIndex={-1} className="overflow-x-clip outline-none">
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap">
            <div className="hero-text">
              <h1 id="hero-title" tabIndex={-1} className="type-display">Your clinic answers and books appointments, day and night</h1>
              <div>
                <p className="mt-3 text-pretty leading-normal text-text-muted md:max-lg:text-lg lg:mt-0">Patients write in French, English, Arabic or Derja. The agent books, moves or cancels after their yes, and you see it in the agenda.</p>
                <div className="hero-actions">
                  <Link ref={cta} to="/demo" {...prefetch('demo')} className="btn btn-primary btn-lg">Try the live demo</Link>
                  <Link to="/clinic" {...prefetch('clinic')} className="link link-row max-md:self-center">See the clinic dashboard</Link>
                </div>
              </div>
            </div>
            <HeroScene />
          </div>
        </section>
        <AfterHours />
        <Steps />
        <Features />
        <section className="bg-raised" aria-labelledby="rules-title">
          <div className="wrap section grid gap-x-6 gap-y-8 lg:grid-cols-12">
            <h2 id="rules-title" className="title-section lg:col-span-4">Rules the AI cannot skip</h2>
            <div className="lg:col-span-8"><RulesTable /><Link to="/how-it-works" {...prefetch('how')} className="link link-row mt-2">How it works</Link></div>
          </div>
        </section>
        <Results />
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  )
}

const EXAMPLES = [
  { at: '13:10', title: '13:10', text: 'Reception is at lunch and a patient wants to move a visit.' },
  { at: '21:40', title: '21:40', text: 'A parent asks for a check-up for their child.' },
  { at: null, title: 'Sunday', text: 'Someone needs a teeth cleaning next week.' },
]
const share = (t: string) => `${(minutes(t) / 1440) * 100}%`

/** One weekday from midnight to midnight, the opening hours lit, and a Sunday with none. */
function AfterHours() {
  const [open, close] = opening_hours.tue
  return (
    <section data-field="band" className="after-hours bg-band text-band-text" aria-labelledby="after-title">
      <div className="wrap pb-(--space-section)">
        <h2 id="after-title" className="title-section">Patients also write when the desk is closed</h2>
        <p className="mt-4 text-lg text-band-muted">A call you miss or a late message can wait until the next day.</p>
        <div className="day24">
          <div aria-hidden className="day24-axis" style={{ '--open': share(open), '--close': share(close) } as CSSProperties}>
            {['00:00', '06:00', open, '12:00', close, '24:00'].map((h) => <span key={h} className="day24-hour type-axis" data-lit={(h === '12:00' || h === open) || undefined} style={{ '--at': share(h) } as CSSProperties}>{h.slice(0, 2)}</span>)}
            <div className="day24-lit"><span className="type-dense text-xs font-semibold">Open</span></div>
          </div>
          <div aria-hidden className="day24-sunday"><span className="type-dense text-xs font-semibold">Closed</span></div>
          <ol className="day24-notes" aria-label="Three example moments">
            {EXAMPLES.map((e) => (
              <li key={e.title} data-sunday={e.at ? undefined : ''} style={{ '--at': e.at ? share(e.at) : undefined } as CSSProperties}>
                <strong className="type-time block text-3xl">{e.title}<span className="sr-only">. </span></strong>
                <span className="mt-1.5 block text-base leading-snug text-band-text">{e.text}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-10 grid gap-x-6 gap-y-3 md:mt-14 lg:grid-cols-12">
          <p className="text-xl leading-snug lg:col-span-7">The clinic in this demo is open <strong className="type-time whitespace-nowrap text-3xl">{openHours} of {weekHours}</strong> hours a week.</p>
          <p className="text-lg text-band-muted lg:col-span-5 lg:self-end">The agent can answer and book while reception is closed.</p>
        </div>
      </div>
    </section>
  )
}

function Steps() {
  const steps: { title: string; body: string; wide: string; fragment: ReactNode }[] = [
    {
      title: 'The patient writes', body: 'In the web chat, in their own words. No form.', wide: 'lg:col-span-4',
      fragment: (
        <>
          <p className="bubble bubble-patient !max-w-full text-base leading-snug">{scene.message}</p>
          <p className="bubble bubble-agent flex gap-1.5 !py-3.5">{[1, 2, 3].map((i) => <i key={i} className="size-2 rounded-full bg-text-muted" />)}</p>
          <p className="step-composer"><span>Ask for an appointment…</span><span className="grid size-9 place-items-center rounded-(--radius-block) bg-primary text-on-primary"><Send className="size-5" strokeWidth={1.75} /></span></p>
        </>
      ),
    },
    {
      title: 'They pick a time and say yes', body: 'The agent offers free times. Nothing is booked before the yes.', wide: 'lg:col-span-3',
      fragment: (
        <>
          <p className="font-semibold">{longDate(scene.day)}</p>
          {scene.slots.map((s) => <div key={s.time} className="time-cell !min-h-16" data-picked={s.picked ? '' : undefined}><span className="type-time text-4xl">{s.time}</span>{s.picked && <Check className="mark size-5" strokeWidth={2.5} />}</div>)}
        </>
      ),
    },
    {
      title: 'You see it in the agenda', body: 'The visit appears under the right practitioner.', wide: 'lg:col-span-5',
      fragment: (
        <>
          <p className="font-semibold">{doctor.name}</p>
          <div>
            <LaneAxis narrow />
            <div className="lane h-20 border-y border-border">
              <LaneBase windows={doctor.windows} />
              {scene.visits.filter((v) => v.practitioner_id === doctor.id).map((v) => <SceneVisit key={v.start} visit={v} className="inset-y-2" />)}
            </div>
          </div>
          <p className="chip self-start"><span className="own chip-icon" />Your booking, {own.start}</p>
        </>
      ),
    },
  ]
  return (
    <section className="wrap section" aria-labelledby="steps-title">
      <h2 id="steps-title" className="title-section">How a booking happens</h2>
      <ol className="steps mt-8 lg:mt-12">
        {steps.map((step, i) => (
          <li key={step.title} className={step.wide}>
            <div aria-hidden className="crop step-fragment">{step.fragment}</div>
            <div className="step-text">
              <span aria-hidden className="step-number type-time">{i + 1}</span>
              <h3 className="text-xl font-bold leading-snug">{step.title}</h3>
              <p className="mt-1 max-w-[34ch] text-base text-text-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function SceneVisit({ visit: v, className }: { visit: (typeof scene.visits)[number]; className: string }) {
  return <span data-channel={v.channel} data-mine={v.mine || undefined} className={`visit absolute ${className}`} style={at(v.start, v.end)}><VisitLabel start={v.start} service={v.service} channel={v.mine ? undefined : v.channel as ChannelId} /></span>
}

const SAMPLES = [
  { label: 'French', lang: 'fr', text: 'Bonjour, je voudrais un détartrage demain matin' },
  { label: 'English', lang: 'en', text: "Hi, I'd like a teeth cleaning next week in the morning" },
  { label: 'Derja', lang: 'aeb-Latn', text: 'Aslema, n7eb na3mel détartrage ghodwa la3chiya' },
  { label: 'Arabic', lang: 'ar', text: 'مرحبا، أريد موعدا لتنظيف الأسنان يوم الخميس' },
]

function Feature({ kind, Icon, title, body, className, children }: { kind: string; Icon: LucideIcon; title: string; body?: ReactNode; className: string; children?: ReactNode }) {
  return (
    <div data-kind={kind} className={`feature ${className}`}>
      <div>
        <h3><Icon strokeWidth={1.75} aria-hidden />{title}</h3>
        {body && <p className="mt-1.5 max-w-[56ch] text-base text-text-muted">{body}</p>}
      </div>
      {children}
    </div>
  )
}

function Features() {
  const free = scene.slots.find((s) => !s.picked)!
  return (
    <section className="border-y border-border bg-surface" aria-labelledby="features-title">
      <div className="wrap section">
        <h2 id="features-title" className="title-section">What your front desk gets</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:mt-12 lg:grid-cols-12 lg:gap-6">
          <Feature kind="languages" Icon={Languages} className="md:col-span-2 lg:col-span-7" title="Speaks like your patients" body="A teeth cleaning, asked for in four languages.">
            <dl className="samples grid gap-3.5">
              {SAMPLES.map((s) => (
                <div key={s.lang} className="flex items-center gap-3">
                  <dt className="w-14 shrink-0 text-center text-2xs font-semibold">{s.label}</dt>
                  <dd lang={s.lang} dir={s.lang === 'ar' ? 'rtl' : undefined} className={`bubble min-w-0 bg-surface text-lg leading-snug ${s.lang === 'ar' ? 'font-[system-ui] !leading-relaxed' : ''}`}>{s.text}</dd>
                </div>
              ))}
            </dl>
          </Feature>
          <Feature kind="hours" Icon={Clock} className="lg:col-span-5" title="Books inside real working hours" body="It offers only free times inside each practitioner's hours, outside lunch and days off.">
            <div aria-hidden>
              <LaneAxis narrow className="ms-16" />
              {scene.practitioners.map((p) => (
                <div key={p.id} className="flex items-center border-t border-border">
                  <span className="type-dense w-16 shrink-0 text-2xs font-semibold">{shortName(p.name)}</span>
                  <div className="lane h-16 min-w-0 flex-1 lg:h-18">
                    <LaneBase windows={p.windows} />
                    {scene.visits.filter((v) => v.practitioner_id === p.id).map((v) => <SceneVisit key={v.start} visit={v} className="inset-y-2" />)}
                  </div>
                </div>
              ))}
            </div>
          </Feature>
          <Feature kind="move" Icon={ArrowRightLeft} className="lg:col-span-5" title="Moves and cancels too" body="The patient asks, checks the new time and confirms.">
            <div className="flex w-full flex-1 flex-col">
              <p className="flex items-center gap-4 *:md:max-lg:text-5xl">
                <span className="sr-only">Old time </span><s className="type-axis text-4xl text-text-muted">{own.start}</s>
                <ArrowRight className="size-6 shrink-0" strokeWidth={1.75} aria-hidden />
                <span className="sr-only">New time </span><span className="type-time text-4xl">{free.time}</span>
              </p>
              <div aria-hidden className="mini-lane mt-4">
                <span className="border-2 border-dashed border-border-strong text-text-muted" style={{ left: 'calc(100% / 6 + 1px)' }}><s className="type-axis">{own.start}</s></span>
                <span className="own" style={{ left: 'calc(100% / 3 + 1px)' }}><b className="type-time text-lg">{free.time}</b></span>
              </div>
            </div>
          </Feature>
          <Feature kind="danger" Icon={HeartPulse} className="md:col-span-2 lg:col-span-7" title="Knows when not to book">
            <div className="flex flex-col gap-x-8 gap-y-4 md:flex-row md:items-center">
              <p className="type-time text-[4rem] md:text-[7rem]" aria-hidden>190</p>
              <div>
                <p className="text-lg font-semibold leading-snug">This may be a life-threatening emergency. Call 190 (SAMU) now or go to the nearest emergency room.</p>
                <p className="mt-3 text-base text-text">Danger signs are recognised in code, before the AI answers. It checks a list of patterns, so unusual wording can escape it.</p>
              </div>
            </div>
          </Feature>
          <div data-kind="whatsapp" className="feature md:col-span-2 lg:col-span-12">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="contents"><MessageCircle className="size-6" strokeWidth={1.75} aria-hidden /><span className="text-xl font-bold">WhatsApp</span></h3> <p className="text-lg text-text">Built and tested, not connected on this public demo.</p></div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Results() {
  return (
    <section className="wrap section" aria-labelledby="results-title">
      <h2 id="results-title" className="title-section">Tested before you try it</h2>
      <div className="eval-strip framed mt-8 lg:mt-12">
        <div>
          <p><strong className="type-display block text-[4rem] leading-none md:text-[4.5rem]">{passed} of {total}</strong> <span className="mt-2 block text-xl font-semibold leading-snug">test conversations passed</span></p>
          <p className="mt-3 text-lg leading-snug">The first run with the AI model passed {firstPassed} of {total}. These test conversations also helped tune the agent.</p>
        </div>
        <div aria-hidden className="strip-dots">{FAMILIES.flatMap((f) => Array.from({ length: f.count }, (_, i) => <i key={f.id + i} data-family={f.id} />))}</div>
        <div className="md:max-xl:col-span-2">
          <FamilyLegend className="xl:flex-col" />
          <p className="mt-4 text-base">{double} double bookings. {invented} invented slots, times or prices. {confirmed} of {changes} changes confirmed first.</p>
          <Link to="/evaluation" {...prefetch('evaluation')} className="link link-row">See the evaluation</Link>
        </div>
      </div>
    </section>
  )
}
