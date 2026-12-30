import { Building2, CircleCheck, Database, HeartPulse, MessageSquare, Pill, ShieldAlert, ShieldCheck, Sparkles, Wrench } from 'lucide-react'
import '../pages.css'
import { FinalCta } from '../components/FinalCta'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
import { Part } from '../components/Part'
import { RulesTable } from '../components/RulesTable'
import { TOOLS } from '../toolLabels'

const STOPS = [
  { title: 'Patient writes', body: 'Web chat. WhatsApp is built, not connected here.', who: 'patient', kind: 'person', Icon: MessageSquare },
  { title: 'Safety check', body: 'Looks for danger signs and pain.', who: 'code', kind: 'code', Icon: ShieldCheck },
  { title: 'Agent', body: 'Understands the request and picks a tool.', who: 'AI model (Google Gemini)', kind: 'ai', Icon: Sparkles },
  { title: 'Tools', body: 'Check each detail before acting.', who: 'code', kind: 'code', Icon: Wrench },
  { title: 'Database', body: 'Holds the agenda and refuses double bookings.', who: 'code', kind: 'code', Icon: Database },
  { title: 'Clinic dashboard', body: 'Shows the visit to the staff.', who: 'you', kind: 'person', Icon: Building2 },
]
const DECIDES = [
  ['Understands four languages', 'Turns "next Monday" into a real date'],
  ['Picks the tool to use', 'Checks the request and runs the tool'],
  ['Words the answer', 'Checks times, prices and dates before it is sent'],
  ['Prepares a booking or a change', "Waits for the patient's yes, then saves it"],
]
const SAFETY = [
  [HeartPulse, 'Life in danger', 'A recognised danger sign gets "call 190 (SAMU)" and no appointment is pushed.'],
  [ShieldAlert, 'Pain', "The patient gets the earliest emergency slots, the clinic's number and when to call 190."],
  [Pill, 'Medication', 'No medical advice. The patient is sent to a pharmacist or the dentist.'],
] as const
const EFFECTS = [
  { title: 'Only reads', tools: Object.entries(TOOLS).filter(([, t]) => t.effect === 'reads') },
  { title: 'Writes something', tools: Object.entries(TOOLS).filter(([name, t]) => t.effect !== 'reads' && name !== 'safety_check') },
]
const PRIVACY = [
  'Names and phone numbers are masked in the clinic views.',
  'You see your own booking in full only in the browser that made it.',
  'Demo bookings are wiped every night.',
  'Server logs hold no names, phones or messages.',
  "Messages are sent to Google's Gemini model to be understood. Don't enter real personal data.",
]

export function HowItWorks() {
  return (
    <>
      <MarketingHeader />
      <main id="content" tabIndex={-1} className="overflow-x-clip outline-none">
        <div className="wrap flow-intro">
          <h1 tabIndex={-1} className="type-display text-5xl"><span className="block text-primary">The AI proposes.</span> <span className="block">The code decides.</span></h1>
          <p className="mt-4 max-w-[62ch] text-lg leading-snug">The AI reads what the patient writes and chooses a tool. Code checks every request against the clinic's rules.</p>
          <section aria-labelledby="flow-title" className="framed flow-panel">
            <h2 id="flow-title" className="text-xl font-bold leading-tight">From message to agenda</h2>
            <ol className="flow">
              {STOPS.map(({ Icon, ...s }) => (
                <li key={s.title} data-kind={s.kind}>
                  <span aria-hidden className="flow-mark"><Icon className="size-6" strokeWidth={1.75} /></span>
                  <div className="flow-label">
                    <h3 className="text-lg font-bold leading-snug">{s.title}</h3>
                    <p className="text-xs text-text-muted">{s.who}</p>
                    <p className="mt-2 leading-snug">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <Part id="decides" title="Who decides what">
          <table className="w-full table-fixed border-collapse">
            <thead><tr className="text-start text-xl">
              <th scope="col" className="bg-primary px-4 py-4 text-start font-bold leading-snug text-on-primary">The AI does</th>
              <th scope="col" className="bg-text px-4 py-4 text-start font-bold leading-snug text-bg">The code does</th>
            </tr></thead>
            <tbody>{DECIDES.map(([ai, code]) => <tr key={ai} className="border-b border-border align-top"><td className="px-4 py-4 text-lg leading-snug">{ai}</td><td className="border-s border-border px-4 py-4 text-lg font-semibold leading-snug">{code}</td></tr>)}</tbody>
          </table>
          <p className="mt-5 max-w-[65ch] text-text-muted">If the AI model is down or at its limit, simple offline rules answer so patients can still book.</p>
        </Part>

        <Part id="tools" title="The eight tools">
          <div className="grid items-start gap-4 md:grid-cols-2">
            {EFFECTS.map((group) => (
              <div key={group.title} className="panel">
                <h3 className="text-lg font-bold">{group.title}</h3>
                <ul>
                  {group.tools.map(([name, tool]) => (
                    <li key={name} className="border-t border-border-subtle py-3 first:mt-2">
                      <span className="block font-semibold leading-snug">{tool.label}</span>
                      <span className="block break-words text-xs text-text-muted">{name}</span>
                      {tool.effect !== 'reads' && <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs font-semibold leading-tight"><CircleCheck className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />{tool.effect}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-5 max-w-[65ch] text-text-muted">The safety check is not a tool the AI can choose. The code runs it first.</p>
        </Part>

        <Part id="rules" title="Rules the AI cannot skip"><RulesTable detailed /></Part>

        <section className="border-t border-border bg-raised" aria-labelledby="safety">
          <div className="wrap section">
            <h2 id="safety" className="title-section">Safety</h2>
            <dl className="safety-rows">
              {SAFETY.map(([Icon, title, body]) => <div key={title}><dt><Icon className="size-7 shrink-0" strokeWidth={1.75} aria-hidden /> {title}</dt><dd>{body}</dd></div>)}
            </dl>
            <p className="mt-6 max-w-[65ch]">These checks are lists of patterns. Unusual wording can escape them. The AI has the same instructions, without the guarantee.</p>
          </div>
        </section>

        <div className="wrap section grid gap-x-12 gap-y-14 lg:grid-cols-2">
          <section aria-labelledby="privacy">
            <h2 id="privacy" className="title-section">Privacy</h2>
            <ul className="mt-6 border-t border-text">{PRIVACY.map((item) => <li key={item} className="border-b border-border py-4 text-lg leading-snug">{item}</li>)}</ul>
          </section>
          <section aria-labelledby="connect">
            <h2 id="connect" className="title-section">WhatsApp and your calendar</h2>
            <div className="mt-6 grid max-w-[60ch] gap-4 text-lg">
              <p>WhatsApp is built and tested, not connected on this public demo.</p>
              <p>The agenda here is Mawid's own. Connecting your existing calendar is extra integration work.</p>
              <p>A real clinic also needs a staff login. This demo has none so you can look around.</p>
            </div>
          </section>
        </div>
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  )
}
