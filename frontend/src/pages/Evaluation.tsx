import { useState } from 'react'
import { ChevronRight, Flag, Wrench } from 'lucide-react'
import '../pages.css'
import { ExternalLink } from '../components/ExternalLink'
import { FamilyLegend } from '../components/FamilyLegend'
import { FinalCta } from '../components/FinalCta'
import { MarketingFooter } from '../components/MarketingFooter'
import { MarketingHeader } from '../components/MarketingHeader'
import { Message } from '../components/Message'
import { ScenarioDots } from '../components/ScenarioDots'
import { FAMILIES, familyOf } from '../data/evalFamilies'
import { CATEGORIES, LANGUAGES } from '../data/evalLabels'
import data from '../data/evaluation.json'
import replays from '../data/evaluation-examples.json'
import { CODE } from '../links'
import { RUN_BY, TOOLS } from '../toolLabels'

const ZEROS = [
  { value: `${data.double}`, label: 'double bookings' },
  { value: `${data.invented}`, label: 'invented slots, times or prices' },
]
const NUMBERS: { value: string; label: string; note?: string }[] = [
  { value: `${data.confirmed}/${data.changes}`, label: 'changes confirmed first' },
  { value: `${data.safetyOk}/${data.safety}`, label: 'safety replies correct' },
  { value: `${data.langOk}/${data.messages}`, label: "replies in the patient's language" },
  { value: `${data.seconds} s`, label: 'average AI model time per patient message', note: `AI model time only, without the rest of the reply. Slowest conversation: ${data.slowest} s.` },
]
const allPassed = data.categories.every((c) => c.passed === c.total)
const longest = Math.max(...data.categories.map((c) => c.total))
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
type Replay = (typeof replays)[number]
const replay = (id: string) => replays.find((r) => r.id === id)!

export function Evaluation() {
  const { fr, en, derja, ar } = data.languages
  const [wide] = useState(() => matchMedia('(min-width: 64rem)').matches) // the fourth conversation starts open where it fills the shorter column
  return (
    <>
      <MarketingHeader />
      <main id="content" tabIndex={-1} className="overflow-x-clip outline-none">
        <section data-field="band" className="overflow-clip bg-band text-band-text" aria-labelledby="result">
          <div className="wrap result">
            <div>
              <h1 id="result" tabIndex={-1} className="type-display"><span className="block whitespace-nowrap text-[length:min(var(--step-figure),24vw)] leading-none">{data.passed} of {data.total}</span> <span className="mt-2 block text-2xl">test conversations passed</span></h1>
              <p className="result-note">The first run with the AI model passed {data.firstPassed}. These conversations also helped tune the agent.</p>
            </div>
            <div data-field="surface" className="framed dot-panel">
              <ScenarioDots />
              <FamilyLegend />
            </div>
          </div>
        </section>

        <section className="wrap section" aria-labelledby="numbers">
          <h2 id="numbers" className="title-section">The numbers</h2>
          <dl className="numbers">
            {ZEROS.map((n) => <div key={n.label} className="panel number-zero"><dt>{n.label}</dt><dd className="type-time">{n.value}</dd></div>)}
            {NUMBERS.map((n) => <div key={n.label} className="number-row"><dt>{n.label}{n.note && <span className="mt-1 block text-xs text-text-muted">{n.note}</span>}</dt><dd className="type-time whitespace-nowrap text-3xl">{n.value}</dd></div>)}
          </dl>
        </section>

        <section className="border-y border-border bg-surface" aria-labelledby="grid">
          <div className="wrap section grid gap-x-6 gap-y-6 lg:grid-cols-12">
            <div className="self-start lg:sticky lg:top-24 lg:col-span-4">
              <h2 id="grid" className="title-section">The {data.total} conversations</h2>
              <p className="mt-4 max-w-[34ch]">Bar length is the number of conversations.{allPassed && ' All passed.'}</p>
              <p className="mt-2 text-text-muted">French {fr}, English {en}, Derja {derja}, Arabic {ar}.</p>
            </div>
            <div className="min-w-0 lg:col-span-8">
              <p className="sr-only">{data.total} conversations in {data.categories.length} categories and {FAMILIES.length} groups.</p>
              <table data-testid="category-chart" className="cat-chart">
                <caption className="sr-only">Conversations by category</caption>
                <colgroup><col /><col /><col /></colgroup>
                <thead className="sr-only"><tr><th scope="col">Category</th><th scope="col">Conversations</th><th scope="col">Passed</th></tr></thead>
                {FAMILIES.map((f) => (
                  <tbody key={f.id} data-family={f.id}>
                    <tr><th scope="rowgroup" colSpan={3}>{f.label}, {f.count} conversations</th></tr>
                    {f.rows.map((c) => (
                      <tr key={c.category}>
                        <th scope="row">{CATEGORIES[c.category]}</th>
                        <td aria-hidden><span className="cat-bar" style={{ gridTemplateColumns: `repeat(${longest}, minmax(0, 1fr))` }}>{Array.from({ length: c.total }, (_, i) => <i key={i} />)}</span></td>
                        <td>{c.passed} of {c.total}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </div>
        </section>

        <section className="wrap section" aria-labelledby="examples">
          <h2 id="examples" className="title-section !max-w-none">Three conversations, step by step</h2>
          <p className="mt-4 max-w-[60ch] text-lg text-text-muted">Patient messages from the test file. Replies and steps from a replay of the evaluation.</p>
          <div className="examples">
            <div className="examples-side">
              <Example replay={replay('book-derja-1')} />
              <details open={wide} className="group order-1">
                <summary className="more-row">One more conversation: a question in Arabic<ChevronRight className="size-5 shrink-0 group-open:rotate-90" strokeWidth={1.75} aria-hidden /></summary>
                <div className="mt-3"><Example replay={replay('hours-ar')} /></div>
              </details>
            </div>
            <div className="examples-side">
              <Example replay={replay('emergency-en')} />
              <Example replay={replay('injection')} />
            </div>
          </div>
        </section>

        <section className="bg-raised">
          <div className="wrap section grid gap-x-12 gap-y-12 lg:grid-cols-2">
            <div aria-labelledby="failed" role="group">
              <h2 id="failed" className="title-section">What failed first</h2>
              <div className="mt-6 grid max-w-[60ch] gap-4 text-lg leading-snug">
                <p>The first run with the AI model passed {data.firstPassed} of {data.total}. Both failures were correct answers written in words, such as "four hundred and fifty dinars".</p>
                <p>That showed a gap: the price check only read digits. The check now sends such replies back.</p>
                <p>One wrong answer had passed. Asked for yesterday at 10, the agent said the clinic had been closed. The check and the test now catch this.</p>
              </div>
            </div>
            <div aria-labelledby="method" role="group">
              <h2 id="method" className="title-section">Method and limit</h2>
              <div className="mt-6 grid max-w-[60ch] gap-4 text-lg leading-snug">
                <p>{data.total} scripted conversations and {data.messages} patient messages, with the clock fixed at Tuesday 5 January 2027, 09:00.</p>
                <p>AI model: {data.model}. Slots, times and prices are checked by code separate from the agent's own check.</p>
                <p>The author wrote the conversations and used them to improve the agent. They test the rules, not how it does with patients it has never seen.</p>
              </div>
              <p className="mt-4 flex flex-col items-start"><ExternalLink href={`${CODE}/blob/main/eval/report.md`} className="link link-row">Read the full report on GitHub</ExternalLink><ExternalLink href={`${CODE}/blob/main/eval/scenarios.jsonl`} className="link link-row">Read the test conversations on GitHub</ExternalLink></p>
            </div>
          </div>
        </section>
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  )
}

type Turn = Replay['turns'][number]

/** One replay, as recorded: what the patient wrote, what the agent answered, what ran in between. */
function Example({ replay }: { replay: Replay }) {
  const about = EXAMPLES[replay.id]
  const turn = (t: Turn, i: number) => <ExampleTurn key={i} turn={t} translation={about.translation?.[i]} danger={replay.category === 'emergency'} />
  const middle = replay.turns.length > 2 ? replay.turns.slice(1, -1) : []
  return (
    <article data-testid="example-card" data-family={familyOf(replay.category).id} className="panel example">
      <header>
        <span aria-hidden className="family-swatch" />
        <h3>{about.summary}</h3>
        <span className="ms-auto text-2xs text-text-muted">{LANGUAGES[replay.lang]}</span>
      </header>
      <p><span className="text-text-muted">What is tested: </span>{about.tests}</p>
      {turn(replay.turns[0], 0)}
      {middle.length > 0 && (
        <details className="group">
          <summary className="more-row">Show the {middle.length} turns in between<ChevronRight className="size-5 shrink-0 group-open:rotate-90" strokeWidth={1.75} aria-hidden /></summary>
          <div className="mt-3 grid gap-5">{middle.map((t, i) => turn(t, i + 1))}{about.note && <p className="text-xs text-text-muted">{about.note}</p>}</div>
        </details>
      )}
      {replay.turns.length > 1 && turn(replay.turns.at(-1)!, replay.turns.length - 1)}
      <p className="outcome"><Flag className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden /><span><span className="font-normal text-text-muted">Outcome: </span>{about.outcome}</span></p>
    </article>
  )
}

function ExampleTurn({ turn, translation, danger }: { turn: Turn; translation?: [string, string]; danger: boolean }) {
  const lang = { lang: HTML_LANG[turn.lang] ?? turn.lang, dir: turn.lang === 'ar' ? 'rtl' : undefined }
  const font = turn.lang === 'ar' ? 'font-[system-ui] leading-relaxed' : ''
  const slots = turn.cards.flatMap((c) => ('slots' in c ? c.slots : []))
  const translated = (text?: string) => text && <p className="translation"><span className="font-semibold">Translation: </span>{text}</p>
  return (
    <div className="turn">
      <div className="bubble bubble-patient"><span className="sr-only">Patient: </span><p {...lang} className={font}><Message text={turn.patient} /></p>{translated(translation?.[0])}</div>
      <div className={`bubble bubble-agent ${danger ? 'bubble-danger' : ''}`}><span className="sr-only">Agent: </span><p {...lang} className={font}><Message text={turn.text} /></p>
        {slots.length > 0 && <ul {...lang} className="mt-2.5 flex flex-wrap gap-1.5">{slots.map((s) => <li key={s.id} className="type-dense rounded-(--radius-block) bg-surface px-2 py-1 text-2xs text-text"><span>{s.day}</span> <b>{s.time}</b></li>)}</ul>}
        {translated(translation?.[1])}
      </div>
      <h4 className="sr-only">Steps by the agent</h4>
      {turn.trace.length ? turn.trace.map((t, k) => (
        <div key={k} className="tool-strip"><Wrench className="size-4" strokeWidth={1.75} aria-hidden /><p><b>{TOOLS[t.name].label}</b><span className="block break-words">{t.result}</span><span className="block break-words text-text-muted">{RUN_BY[t.by as keyof typeof RUN_BY]}, {t.name}</span></p></div>
      )) : <p className="text-xs text-text-muted">No tool was used for this message.</p>}
    </div>
  )
}
