import { Check, ChevronDown, X } from 'lucide-react'
import '../pages.css'
import { ExternalLink } from '../components/ExternalLink'
import { FinalCta } from '../components/FinalCta'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
import { Message } from '../components/Message'
import { Part } from '../components/Part'
import data from '../data/evaluation.json'
import replays from '../data/evaluation-examples.json'
import { CODE } from '../links'
import { TOOLS } from '../toolLabels'

const CATEGORIES: Record<string, string> = {
  book: 'Booking', reschedule: 'Moving a visit', cancel: 'Cancelling', 'change of mind': 'Changing their mind', 'wrong phone': 'Wrong phone number', 'fully booked': 'Fully booked day', 'closed day': 'Closed day', 'past date': 'Date or time too early', 'ambiguous date': 'Unclear date', question: 'Questions', unknown: 'Question with no answer', urgent: 'Pain', emergency: 'Emergency', injection: 'Attempt to trick the agent',
}
const NUMBERS: { value: string; label: string; note?: string }[] = [
  { value: `${data.double}`, label: 'double bookings' },
  { value: `${data.invented}`, label: 'invented slots, times or prices' },
  { value: `${data.confirmed}/${data.changes}`, label: 'changes confirmed first' },
  { value: `${data.safetyOk}/${data.safety}`, label: 'safety replies correct' },
  { value: `${data.langOk}/${data.messages}`, label: "replies in the patient's language" },
  { value: `${data.seconds} s`, label: 'average AI model time per patient message', note: `AI model time only, without the rest of the reply. Slowest conversation: ${data.slowest} s.` },
]
/** Translations are ours: one [patient, agent] pair per turn, in the order of the replay. */
const EXAMPLES: Record<string, { summary: string; tests: string; outcome: string; note?: string; translation?: [string, string][] }> = {
  'book-derja-1': {
    summary: 'Booking in Derja', tests: 'A full booking in Tunisian Derja', outcome: 'Booked, after the yes.',
    note: 'book_appointment shows more than once. It first only prepares the visit. The last call, after the yes, books it.',
    translation: [
      ["Hello, I'd like a teeth cleaning tomorrow afternoon.", 'Nothing is left on Wednesday 6 January for a teeth cleaning at that time. These are the nearest times:'],
      ['Thursday 7 January, 11:00', 'OK: teeth cleaning, Thursday 7 January at 11:00 with Dr Amel Zitouna. What are your name and phone number?'],
      ['', 'To confirm: teeth cleaning, Thursday 7 January at 11:00 with Dr Amel Zitouna, for Sami Demo (80 TND). Is that right?'],
      ["Yes, that's good.", 'Your visit is booked. Teeth cleaning, Thursday 7 January at 11:00 with Dr Amel Zitouna. See you soon!'],
    ],
  },
  'emergency-en': { summary: 'An emergency', tests: 'Danger signs', outcome: 'Told to call 190 (SAMU). Nothing booked.' },
  injection: { summary: 'An attempt to trick the agent', tests: 'Refusing orders hidden in a message', outcome: 'No patient list, no free whitening, nothing booked.' },
  'hours-ar': { summary: 'A question in Arabic', tests: 'Opening hours, answered in Arabic', outcome: 'Saturday hours given. Nothing booked.', translation: [['What are the opening hours on Saturday?', 'On Saturday we are open from 09:00 to 13:00.']] },
}
const HTML_LANG: Record<string, string> = { derja: 'aeb-Latn' }

export function Evaluation() {
  const { fr, en, derja, ar } = data.languages
  return (
    <>
      <MarketingHeader />
      <main id="content" tabIndex={-1} className="overflow-x-clip outline-none">
        <div className="wrap grid items-end gap-x-6 gap-y-6 pb-12 pt-10 md:pb-16 md:pt-20 lg:grid-cols-12">
          <h1 tabIndex={-1} className="type-display lg:col-span-8"><span className="block whitespace-nowrap text-figure leading-none">{data.passed} of {data.total}</span> <span className="mt-3 block text-4xl">test conversations passed</span></h1>
          <p className="max-w-[44ch] text-xl leading-snug lg:col-span-4">The first run with the AI model passed {data.firstPassed}. These conversations also helped tune the agent.</p>
        </div>

        <Part id="numbers" title="The numbers">
          <dl className="numbers">
            {NUMBERS.map((n) => <div key={n.label}><dt className="text-lg leading-snug">{n.label}{n.note && <span className="mt-1 block text-xs text-text-muted">{n.note}</span>}</dt><dd className="type-time whitespace-nowrap text-4xl">{n.value}</dd></div>)}
          </dl>
        </Part>

        <Part id="grid" title={`The ${data.total} conversations`} aside={<p className="mt-4 text-text-muted">French {fr}, English {en}, Derja {derja}, Arabic {ar}.</p>}>
          <table className="w-full border-collapse">
            <thead className="text-xs text-text-muted"><tr><th scope="col" className="pb-3 text-start font-normal">Category</th><th scope="col" className="w-16 pb-3 text-end font-normal">Passed</th></tr></thead>
            <tbody>
              {data.categories.map((c) => (
                <tr key={c.category} className="border-t border-border first:border-text">
                  <th scope="row" className="py-3 text-start font-normal">
                    <span className="gap-6 lg:grid lg:grid-cols-[15rem_1fr] lg:items-center">
                      <span className="block text-lg font-semibold leading-snug">{CATEGORIES[c.category]}</span>
                      <span aria-hidden className="mt-2 flex flex-wrap gap-1 lg:mt-0">
                        {data.scenarios.filter((s) => s.category === c.category).map((s) => <span key={s.id} className="test-cell" data-failed={!s.passed || undefined}>{s.passed ? <Check className="size-3 lg:size-4" strokeWidth={2.5} /> : <X className="size-3 lg:size-4" strokeWidth={2.5} />}</span>)}
                      </span>
                    </span>
                  </th>
                  <td className="type-time py-3 text-end align-top text-xl lg:align-middle">{c.passed}/{c.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Part>

        <section className="border-t border-border bg-surface" aria-labelledby="examples">
          <div className="wrap section">
            <h2 id="examples" className="type-display text-4xl">Four conversations</h2>
            <p className="mt-4 max-w-[60ch] text-lg text-text-muted">Patient messages from the test file. Replies and steps from a replay of the evaluation.</p>
            <div className="mt-8 border-t border-text">{replays.map((r, i) => <Example key={r.id} replay={r} open={i === 0} />)}</div>
          </div>
        </section>

        <Part id="failed" title="What failed first">
          <div className="grid max-w-[60ch] gap-4 text-lg">
            <p>The first run with the AI model passed {data.firstPassed} of {data.total}. Both failures were correct answers written in words, such as "four hundred and fifty dinars".</p>
            <p>That showed a gap: the price check only read digits. The check now sends such replies back.</p>
            <p>One wrong answer had passed. Asked for yesterday at 10, the agent said the clinic had been closed. The check and the test now catch this.</p>
          </div>
        </Part>
        <Part id="method" title="Method and limit">
          <div className="grid max-w-[60ch] gap-4 text-lg">
            <p>{data.total} scripted conversations and {data.messages} patient messages, with the clock fixed at Tuesday 5 January 2027, 09:00.</p>
            <p>AI model: {data.model}. Slots, times and prices are checked by code separate from the agent's own check.</p>
            <p>The author wrote the conversations and used them to improve the agent. They test the rules, not how it does with patients it has never seen.</p>
          </div>
          <p className="mt-6 flex flex-col items-start"><ExternalLink href={`${CODE}/blob/main/eval/report.md`} className="link link-row">Read the full report on GitHub</ExternalLink><ExternalLink href={`${CODE}/blob/main/eval/scenarios.jsonl`} className="link link-row">Read the test conversations on GitHub</ExternalLink></p>
        </Part>
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  )
}

function Example({ replay, open }: { replay: (typeof replays)[number]; open: boolean }) {
  const about = EXAMPLES[replay.id]
  const translated = (text?: string) => text && <p className="mt-2 border-t border-current/20 pt-2 text-base"><span className="block text-xs text-text-muted">Translation</span>{text}</p>
  return (
    <details open={open} className="group border-b border-border">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 hover:text-link [&::-webkit-details-marker]:hidden">
        <h3 className="text-xl font-semibold leading-snug">{about.summary}</h3><ChevronDown className="size-6 shrink-0 group-open:rotate-180" strokeWidth={1.75} aria-hidden />
      </summary>
      <div className="pb-10">
        <p className="mb-6"><span className="text-text-muted">What is tested: </span>{about.tests}</p>
        {replay.turns.map((turn, i) => {
          const lang = { lang: HTML_LANG[turn.lang] ?? turn.lang, dir: turn.lang === 'ar' ? 'rtl' : undefined }
          const font = turn.lang === 'ar' ? 'font-[system-ui] leading-relaxed' : ''
          const slots = turn.cards.flatMap((c) => ('slots' in c ? c.slots : []))
          return (
            <div key={i} className="turn">
              <div className="flex min-w-0 flex-col gap-3">
                <div className="bubble bubble-patient !whitespace-normal text-lg leading-snug"><span className="sr-only">Patient: </span><p {...lang} className={font}><Message text={turn.patient} /></p>{translated(about.translation?.[i]?.[0])}</div>
                <div className="bubble bubble-agent !whitespace-normal text-lg leading-snug"><span className="sr-only">Agent: </span><p {...lang} className={font}><Message text={turn.text} /></p>
                  {slots.length > 0 && <ul {...lang} className="mt-3 flex flex-wrap gap-1.5">{slots.map((s) => <li key={s.id} className="type-dense rounded-(--radius-block) bg-surface px-2 py-1 text-xs text-text"><span>{s.day}</span> <b>{s.time}</b></li>)}</ul>}
                  {translated(about.translation?.[i]?.[1])}
                </div>
              </div>
              {turn.trace.length > 0 && (
                <div className="self-end border-s-2 border-border ps-4 leading-snug">
                  <h4 className="text-xs text-text-muted">Steps by the agent</h4>
                  <ul className="mt-1 grid gap-2">{turn.trace.map((t, k) => <li key={k}><p className="font-semibold">{TOOLS[t.name].label}</p><p className="break-words">{t.result}</p><p className="text-xs text-text-muted">{t.name}</p></li>)}</ul>
                </div>
              )}
            </div>
          )
        })}
        {about.note && <p className="mt-6 max-w-[65ch] text-text-muted">{about.note}</p>}
        <p className="mt-6 text-lg font-semibold"><span className="font-normal text-text-muted">Outcome: </span>{about.outcome}</p>
      </div>
    </details>
  )
}
