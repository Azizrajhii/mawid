import '../pages.css'
import { FinalCta } from '../components/FinalCta'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
import { Part } from '../components/Part'
import { RulesTable } from '../components/RulesTable'
import { TOOLS } from '../toolLabels'

const STOPS = [
  { title: 'Patient writes', body: 'Web chat. WhatsApp is built, not connected here.', who: 'patient', kind: 'person' },
  { title: 'Safety check', body: 'Looks for danger signs and pain.', who: 'code', kind: 'code' },
  { title: 'Agent', body: 'Understands the request and picks a tool.', who: 'AI model (Google Gemini)', kind: 'ai' },
  { title: 'Tools', body: 'Check each detail before acting.', who: 'code', kind: 'code' },
  { title: 'Database', body: 'Holds the agenda and refuses double bookings.', who: 'code', kind: 'code' },
  { title: 'Clinic dashboard', body: 'Shows the visit to the staff.', who: 'you', kind: 'person' },
]
const DECIDES = [
  ['Understands four languages', 'Turns "next Monday" into a real date'],
  ['Picks the tool to use', 'Checks the request and runs the tool'],
  ['Words the answer', 'Checks times, prices and dates before it is sent'],
  ['Prepares a booking or a change', "Waits for the patient's yes, then saves it"],
]
const SAFETY = [
  ['Life in danger', 'A recognised danger sign gets "call 190 (SAMU)" and no appointment is pushed.'],
  ['Pain', "The patient gets the earliest emergency slots, the clinic's number and when to call 190."],
  ['Medication', 'No medical advice. The patient is sent to a pharmacist or the dentist.'],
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
        <div className="wrap pb-12 pt-10 md:pb-16 md:pt-20">
          <h1 tabIndex={-1} className="type-display text-5xl"><span className="block text-primary">The AI proposes.</span> <span className="block">The code decides.</span></h1>
          <p className="mt-6 max-w-[48ch] text-xl leading-snug">The AI reads what the patient writes and chooses a tool. Code checks every request against the clinic's rules.</p>
        </div>

        <section className="border-t border-border bg-surface" aria-labelledby="flow-title">
          <div className="wrap section">
            <h2 id="flow-title" className="type-display text-4xl">From message to agenda</h2>
            <ol className="flow">
              {STOPS.map((s) => (
                <li key={s.title} data-kind={s.kind}>
                  <span aria-hidden className="flow-mark" />
                  <div className="flow-label">
                    <h3 className="text-lg font-semibold leading-snug">{s.title}</h3>
                    <p className="text-xs text-text-muted">{s.who}</p>
                    <p className="mt-2 leading-snug">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Part id="decides" title="Who decides what">
          <table className="w-full table-fixed border-collapse">
            <thead><tr className="text-start text-xl">
              <th scope="col" className="bg-primary-soft px-4 py-4 text-start font-semibold leading-snug text-on-primary-soft">The AI does</th>
              <th scope="col" className="bg-text px-4 py-4 text-start font-semibold leading-snug text-bg">The code does</th>
            </tr></thead>
            <tbody>{DECIDES.map(([ai, code]) => <tr key={ai} className="border-b border-border align-top"><td className="px-4 py-4 text-lg leading-snug">{ai}</td><td className="border-s border-border px-4 py-4 text-lg font-semibold leading-snug">{code}</td></tr>)}</tbody>
          </table>
          <p className="mt-5 max-w-[65ch] text-text-muted">If the AI model is down or at its limit, simple offline rules answer so patients can still book.</p>
        </Part>

        <Part id="tools" title="The eight tools">
          <table className="w-full table-fixed border-collapse">
            <colgroup><col /><col className="w-32 md:w-56" /></colgroup>
            <thead className="text-xs text-text-muted"><tr><th scope="col" className="pb-3 text-start font-normal">What it does</th><th scope="col" className="pb-3 text-start font-normal">Effect</th></tr></thead>
            <tbody>
              {Object.entries(TOOLS).filter(([name]) => name !== 'safety_check').map(([name, tool]) => (
                <tr key={name} className="border-t border-border align-top first:border-text">
                  <th scope="row" className="py-3.5 pe-4 text-start font-normal"><span className="block text-lg font-semibold leading-snug">{tool.label}</span><span className="block break-words text-xs text-text-muted">{name}</span></th>
                  <td className={`py-3.5 leading-snug ${tool.effect === 'reads' ? 'text-text-muted' : 'font-semibold'}`}>{tool.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-5 max-w-[65ch] text-text-muted">The safety check is not a tool the AI can choose. The code runs it first.</p>
        </Part>

        <Part id="rules" title="Rules the AI cannot skip"><RulesTable detailed /></Part>

        <section className="border-t border-border bg-raised" aria-labelledby="safety">
          <div className="wrap section">
            <h2 id="safety" className="type-display text-4xl">Safety</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-8 lg:mt-12 lg:grid-cols-3">
              {SAFETY.map(([title, body]) => <div key={title} className="border-t-2 border-text pt-4"><dt className="text-2xl font-semibold leading-tight">{title}</dt><dd className="mt-3 max-w-[44ch] text-lg leading-snug">{body}</dd></div>)}
            </dl>
            <p className="mt-10 max-w-[65ch]">These checks are lists of patterns. Unusual wording can escape them. The AI has the same instructions, without the guarantee.</p>
          </div>
        </section>

        <Part id="privacy" title="Privacy">
          <ul className="border-t border-text">{PRIVACY.map((item) => <li key={item} className="border-b border-border py-4 text-lg leading-snug">{item}</li>)}</ul>
        </Part>

        <Part id="connect" title="WhatsApp and your calendar">
          <div className="grid max-w-[60ch] gap-4 text-lg">
            <p>WhatsApp is built and tested, not connected on this public demo.</p>
            <p>The agenda here is Mawid's own. Connecting your existing calendar is extra integration work.</p>
            <p>A real clinic also needs a staff login. This demo has none so you can look around.</p>
          </div>
        </Part>
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  )
}
