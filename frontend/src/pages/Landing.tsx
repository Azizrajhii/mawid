import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ShieldAlert } from 'lucide-react'
import '../landing.css'
import { opening_hours } from '../../../backend/data/clinic.json'
import { prefetch } from '../chunks'
import { changes, confirmed, double, firstPassed, invented, passed, total } from '../data/evaluation.json'
import scene from '../data/hero-scene.json'
import { minutes, shortName } from '../format'
import { FinalCta } from '../components/FinalCta'
import { HeroScene } from '../components/HeroScene'
import { at, LaneAxis, LaneBase } from '../components/Lane'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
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
          <div className="hero-in">
            <div className="hero-text">
              <h1 id="hero-title" tabIndex={-1} className="type-display">
                <span className="lg:block">Your clinic answers </span><span className="lg:block">and books </span><span className="lg:block">appointments, </span><span className="lg:block">day and night</span>
              </h1>
              <p className="hero-sub mt-3 text-pretty text-base leading-normal text-text-muted md:mt-5 md:text-lg">Patients write in French, English, Arabic or Derja. The agent books, moves or cancels after their yes, and you see it in the agenda.</p>
              <div className="relative z-10 mt-4 flex flex-col items-start gap-x-6 gap-y-1 md:mt-7 md:flex-row md:items-center lg:flex-col lg:items-start lg:gap-y-2">
                <Link ref={cta} to="/demo" {...prefetch('demo')} className="btn btn-primary btn-lg w-full md:w-auto">Try the live demo</Link>
                <Link to="/clinic" {...prefetch('clinic')} className="link link-row text-base max-md:self-center">See the clinic dashboard</Link>
              </div>
              <p className="mt-3 text-2xs text-text-muted max-md:hidden">Example day, fictional clinic</p>
            </div>
            <HeroScene />
            <p className="px-4 pt-2 text-2xs text-text-muted md:hidden">Example day, fictional clinic</p>
          </div>
        </section>
        <AfterHours />
        <Steps />
        <Features />
        <section className="wrap section" aria-labelledby="rules-title">
          <div className="grid gap-x-6 gap-y-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 id="rules-title" className="type-display text-3xl">Rules the AI cannot skip</h2>
              <Link to="/how-it-works" {...prefetch('how')} className="link link-row mt-4">How it works</Link>
            </div>
            <div className="lg:col-span-8"><RulesTable /></div>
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
    <section className="after-hours bg-band text-band-text" aria-labelledby="after-title">
      <div className="wrap section">
        <h2 id="after-title" className="type-display max-w-[20ch] text-3xl">Patients also write when the desk is closed</h2>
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
    { title: 'The patient writes', body: 'In the web chat, in their own words. No form.', wide: 'lg:col-span-4', fragment: <p className="bubble bubble-patient !max-w-full text-base">{scene.message}</p> },
    { title: 'They pick a time and say yes', body: 'The agent offers free times. Nothing is booked before the yes.', wide: 'lg:col-span-3', fragment: <div className="time-cell max-w-44" data-picked=""><span className="type-time text-4xl">{own.start}</span></div> },
    {
      title: 'You see it in the agenda', body: 'The visit appears under the right practitioner.', wide: 'lg:col-span-5',
      fragment: (
        <div className="w-full">
          <p className="type-dense mb-1.5 text-xs font-semibold">{doctor.name}</p>
          <LaneAxis />
          <div className="lane h-12 bg-surface">
            <LaneBase windows={doctor.windows} />
            {scene.visits.filter((v) => v.practitioner_id === doctor.id).map((v) => <span key={v.start} data-channel={v.channel} data-mine={v.mine || undefined} className="visit absolute inset-y-1" style={at(v.start, v.end)} />)}
          </div>
        </div>
      ),
    },
  ]
  return (
    <section className="wrap section" aria-labelledby="steps-title">
      <h2 id="steps-title" className="type-display text-3xl">How a booking happens</h2>
      <ol className="steps mt-10 lg:mt-14">
        {steps.map((step, i) => (
          <li key={step.title} className={step.wide}>
            <div aria-hidden className="step-fragment">{step.fragment}</div>
            <div className="step-text">
              <span aria-hidden className="step-number type-time">{i + 1}</span>
              <h3 className="text-lg font-semibold leading-snug">{step.title}</h3>
              <p className="mt-1.5 max-w-[34ch] text-base text-text-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

const SAMPLES = [
  { label: 'French', lang: 'fr', text: 'Bonjour, je voudrais un détartrage demain matin' },
  { label: 'English', lang: 'en', text: "Hi, I'd like a teeth cleaning next week in the morning" },
  { label: 'Derja', lang: 'aeb-Latn', text: 'Aslema, n7eb na3mel détartrage ghodwa la3chiya' },
  { label: 'Arabic', lang: 'ar', text: 'مرحبا، أريد موعدا لتنظيف الأسنان يوم الخميس' },
]

function Feature({ title, body, className = '', children }: { title: string; body: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={`flex flex-col gap-6 ${className}`}>
      <div>
        <h3 className="type-display text-2xl">{title}</h3>
        <p className="mt-2 max-w-[52ch] text-base text-text-muted">{body}</p>
      </div>
      {children}
    </div>
  )
}

function Features() {
  const free = scene.slots.find((s) => !s.picked)!
  return (
    <section className="bg-surface" aria-labelledby="features-title">
      <div className="wrap section">
        <h2 id="features-title" className="type-display text-3xl">What your front desk gets</h2>
        <div className="mt-10 grid gap-x-6 gap-y-14 lg:mt-14 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-24">
          <Feature className="lg:col-span-7" title="Speaks like your patients" body="A teeth cleaning, asked for in four languages.">
            <dl className="grid gap-3">
              {SAMPLES.map((s) => (
                <div key={s.lang} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[4.5rem_1fr]">
                  <dt className="text-xs text-text-muted">{s.label}</dt>
                  <dd lang={s.lang} dir={s.lang === 'ar' ? 'rtl' : undefined} className={`bubble justify-self-start rounded-ee-(--radius-block) bg-primary-soft text-lg leading-snug ${s.lang === 'ar' ? 'font-[system-ui] leading-relaxed' : ''}`}>{s.text}</dd>
                </div>
              ))}
            </dl>
          </Feature>
          <Feature className="lg:col-span-5" title="Books inside real working hours" body="It offers only free times inside each practitioner's hours, outside lunch and days off.">
            <div aria-hidden>
              <LaneAxis className="ms-16" />
              {scene.practitioners.map((p) => (
                <div key={p.id} className="flex items-center border-t border-border">
                  <span className="type-dense w-16 shrink-0 text-xs font-semibold">{shortName(p.name)}</span>
                  <div className="lane h-14 min-w-0 flex-1">
                    <LaneBase windows={p.windows} />
                    {scene.visits.filter((v) => v.practitioner_id === p.id).map((v) => <span key={v.start} data-channel={v.channel} data-mine={v.mine || undefined} className="visit absolute inset-y-3" style={at(v.start, v.end)} />)}
                  </div>
                </div>
              ))}
            </div>
          </Feature>
          <Feature className="lg:col-span-5" title="Moves and cancels too" body="The patient asks, checks the new time and confirms.">
            <p className="flex items-center gap-4">
              <span className="sr-only">Old time </span><s className="type-axis text-5xl text-text-muted">{own.start}</s>
              <ArrowRight className="size-7 shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="sr-only">New time </span><span className="own type-time rounded-(--radius-block) px-3 py-2 text-5xl">{free.time}</span>
            </p>
          </Feature>
          <Feature className="lg:col-span-7" title="Knows when not to book" body="Danger signs are recognised in code, before the AI answers. It checks a list of patterns, so unusual wording can escape it.">
            <p className="flex max-w-[36rem] items-start gap-3 rounded-(--radius-surface) bg-danger-soft p-5 text-lg font-semibold leading-snug text-danger-ink shadow-[inset_0_0_0_2px_var(--color-danger)]">
              <ShieldAlert className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} aria-hidden />
              This may be a life-threatening emergency. Call 190 (SAMU) now or go to the nearest emergency room.
            </p>
          </Feature>
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-lg lg:col-span-12"><strong className="type-display text-2xl">WhatsApp</strong> <span className="text-text-muted">Built and tested, not connected on this public demo.</span></p>
        </div>
      </div>
    </section>
  )
}

function Results() {
  return (
    <section className="border-t border-border" aria-labelledby="results-title">
      <div className="wrap section grid gap-x-6 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="results-title" className="type-display text-3xl">Tested before you try it</h2>
          <p className="mt-8"><strong className="type-display block text-figure leading-none">{passed} of {total}</strong> <span className="mt-3 block text-xl leading-snug">test conversations passed</span></p>
        </div>
        <div className="flex flex-col justify-end gap-4 lg:col-span-5">
          <p className="text-lg">{double} double bookings. {invented} invented slots, times or prices. {confirmed} of {changes} changes confirmed first.</p>
          <p className="text-lg">The first run with the AI model passed {firstPassed} of {total}. These test conversations also helped tune the agent.</p>
          <Link to="/evaluation" {...prefetch('evaluation')} className="link link-row">See the evaluation</Link>
        </div>
      </div>
    </section>
  )
}
