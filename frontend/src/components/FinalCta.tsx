import { Link } from 'react-router'
import { prefetch } from '../chunks'
import { UPWORK } from '../links'
import { ExternalLink } from './ExternalLink'

/** Closes the three marketing pages. */
export function FinalCta() {
  return (
    <section className="bg-brand text-on-brand [&_a:focus-visible]:outline-focus-band" aria-labelledby="cta-title">
      <div className="wrap section grid items-end gap-x-6 gap-y-8 lg:grid-cols-12 lg:py-20">
        <div className="lg:col-span-7">
          <h2 id="cta-title" className="type-display max-w-[16ch] text-5xl">Book a visit and watch it arrive</h2>
          <p className="mt-5 text-lg">Play the patient, then open the clinic's side.</p>
        </div>
        <div className="flex flex-col items-start gap-x-8 gap-y-4 md:max-lg:flex-row md:max-lg:items-center lg:col-span-5">
          <Link to="/demo" {...prefetch('demo')} className="btn btn-lg bg-on-brand text-brand hover:bg-band-accent hover:text-on-band-accent max-md:w-full">Try the live demo</Link>
          <p className="text-base">Want this for your clinic? <ExternalLink href={UPWORK} className="underline underline-offset-3 hover:decoration-2">Message Aziz on Upwork</ExternalLink></p>
        </div>
      </div>
    </section>
  )
}
