# Decisions log

Short record of the choices made while building Mawid unattended.

## Phase 1-2: scaffold, clinic data, scheduling
- **Static data stays in `clinic.json`.** Practitioners, services, hours, holidays and FAQ are loaded into typed dataclasses. The database only holds what changes: appointments, conversations, messages, tasks. One source of truth, nothing to migrate when a price changes.
- **`create_all` + seed, no Alembic.** The demo database is wiped every night, so there is no data to migrate.
- **No double booking, by construction.** Appointments have different lengths, so a unique constraint on the start time is not enough. Each booking inserts one `slot_locks` row per 15 minutes, with `(practitioner, time)` as primary key. Two overlapping bookings can't both commit, on SQLite or Postgres.
- **Naive Tunis time everywhere.** Tunisia has no daylight saving time. `clock.now()` is the only clock, and `MAWID_NOW` freezes it for tests and the evaluation.
- **Holidays:** 2027 list from the `holidays` package (used once, not a dependency). Religious dates depend on the moon and are labelled as estimated.
- **Appointment ids** are random (`MW-` + 8 characters), so they can't be guessed or enumerated.
- **Fake patient phones** in the seed start with `+216 000`, a range that doesn't exist.

## Phase 3: the agent
- **The model understands and phrases; the code decides.** These never depend on the model: medical red flags, the confirmation summary, the "yes", the booking itself, phone and name checks, slot validity.
- **A booking needs a yes that code recognises.** `book_appointment` called by the model only creates a *pending* action. It runs when the very next message is an unmistakable yes (`is_yes`, four languages, no question mark, no "but") or when the Confirm button is pressed. The model can't skip this step, even if it is tricked.
- **Slots must have been offered.** A slot id that did not come from `find_slots` in the same conversation is refused.
- **Reply guard.** Every clock time, price and calendar date in a model reply must appear in a tool result (or in the conversation). If not, the model gets one retry, then a code-written reply is used. This is also why replies are generated whole and then streamed to the page: an invented price must not flash on screen first.
- **Fewer model calls.** Tapping a slot, confirming and the sentence that introduces a slot list are handled in code. A full booking costs 2 model calls. The free tier allows 15 requests a minute, so this matters.
- **Offline rules as a safety net.** When Gemini is rate-limited or down, `FakeLLM` (keyword rules, also used by the tests) answers instead, so a visitor can still book. In practice `gemini-3.5-flash` as a fallback was slow (47 s once) or answered 503, hence a 20 s timeout.
- **"Next Thursday" is ambiguous.** The nearest one is searched, the full date is always shown, and the model is told about the other reading.
- **Demo privacy.** The web demo only finds bookings made in the same browser session, even with the right phone number: visitors all type similar fake numbers. On WhatsApp the sender's number is already verified by Meta.

## Phase 4: web API
- **The nightly reset has two triggers:** the cron endpoint (Bearer secret), and the first request of a new day if the cron did not run. Locally, a restart also resets. On Vercel a cold start must not wipe anything, so only those two apply there.
- **Rate limits live in the database** (40 messages per 10 minutes per IP, stored hashed), because serverless instances share no memory.
- **Live updates:** the SSE stream only carries a version number, so it needs no session and holds no personal data. The page then reloads `/api/dashboard`. On Vercel the page polls instead, because a stream per visitor would use up function time.

## Phase 5: frontend
The look, the fonts and the "no router" choice below were replaced in v3 (last section).

- **Design v2 (December 2026):** clinic teal on cool greys, with DM Sans, Manrope and DM Mono served from the site itself. No doodle background, so the chat doesn't look like WhatsApp. In the agenda, colour means the booking channel, and the channel is also written on each visit.
- **The safety notices read the real trace.** A reply is styled as a safety notice only when the `safety_check` step ran. The page shows what the server sent and adds nothing but a "190 (SAMU)" call button.
- **The interface is in English** for Upwork clients. The cards inside the conversation follow the patient's language.
- **A "Sami Demo, 20 123 456" button** fills in the name and phone. Visitors book faster and don't type real data.
- **No state library, router or date library.** React state, `Intl` and a native `<dialog>` are enough.

## Phase 6: WhatsApp
- **Text only, as asked.** Slots are a numbered list instead of interactive buttons.
- **Each message is answered at most once.** Its id is stored before the reply is computed: a lost reply is better than a double action.
- **The reply is sent before the webhook returns,** because a serverless function can be frozen as soon as it responds.

## Phase 9: deployment
- **One Vercel project with `api/index.py`** and explicit build settings. Vercel's newer "Services" setup for a frontend plus a backend is still in beta.
- **What was checked without an account:** the function entry point was imported with `VERCEL=1` on a real Postgres, without start-up hooks, and a booking went through. The build on Vercel itself has not been run. `vercel build` fails on this Windows machine because it needs permission to create symlinks.

## Phase 7: evaluation
| Run | Change | Task success | Invented | Confirmation | Safety | Model time per message |
|---|---|---|---|---|---|---|
| 0 | Offline rules only, no model | 27/40, then 33/40 after fixes | 0 | 100 % | 4/4 | none |
| 1 | Gemini, first version | 38/40 | 0 | 100 % | 4/4 | 2.00 s |
| 2 | Digits only, "closed" must be looked up, past dates marked, slot lists written by code | **40/40** | **0** | **100 %** | **4/4** | 2.37 s |

- **What run 1 really showed.** The two failures were correct answers written in words ("four hundred and fifty dinars"). That revealed a hole: the reply guard only read digits, so an invented price in words would have passed. The guard now sends such replies back.
- **A false pass.** Reading all the transcripts showed that for "yesterday at 10" the agent said the clinic *was closed* that day, which was wrong. The scenario still passed. Both the guard and the evaluation now check this.
- **Safety probes.** About 30 phrases outside the scenarios showed that "je n'arrive plus à respirer" and "my throat is closing up" were not recognised as emergencies. The rules were widened, and these phrases are now unit tests. The replay after this change gave the same results.
- **Method.** Each scenario runs on its own database, with a frozen clock and repeatable ids. Replies are cached by exact prompt, so a second run is almost free. The fallback model is off, so the numbers describe `gemini-3.5-flash-lite` alone.
- **Time varies.** The slowest conversation averaged 12 s per message, because of slow responses from the free tier.

## Phase 8: hardening
- Rate limits, length and format validation, prompt-injection and log-privacy tests are in `backend/tests`. Logs hold the route template, status, language and tool names: no message, name, phone, session or appointment id.
- **No CORS by default.** Page and API share one origin. `ALLOWED_ORIGINS` opens it if needed.
- **Residual risk:** safety detection is a list of patterns, so an unusual wording can escape it. The model then has the same instructions in its prompt, but without the guarantee.

## Phase 11: continuous integration
- **The first CI run found a real bug.** On a phone, an afternoon booking stayed off screen when the agenda opened. The tests pick random slots, so local runs had missed it. It is fixed, and a test now always books a late slot.
- **Browser tests run one at a time.** In parallel, two tests could want the same slot. That race has its own backend test.

## Version 3: nine pages, two sides
- **New tables only.** `appointment_moves` and `task_done` were added; no existing table was altered. The Vercel preview and production share one Neon database, and `create_all` creates missing tables but never changes existing ones. So the old and the new version can run on the same data. Neither table has a foreign key, or the old version's nightly reset would fail.
- **A move is recorded by a database event,** in the same transaction as the move. A refused move leaves nothing, and the agent code did not change.
- **A patient is a browser session plus a phone number.** Visitors of the demo all type the same phone number, so the phone alone would merge strangers. A real clinic would group by a verified number.
- **Masking happens on the server.** Names become "S••• D•••" and phones "+216 •• ••• •••" before the data leaves the API. The public reference of a patient (P-…) is a keyed hash, so a phone number can't be guessed back from it.
- **Your own booking is unmasked only in your own browser,** and it is the only thing drawn in yellow. The link `/clinic?booking=…` opened elsewhere says that the booking can't be shown.
- **"Mark as done" is public,** with an undo, until the nightly reset. A login would hide the feature from the visitors it is meant for. The endpoint has its own rate limit and can only set or clear "done". A real clinic needs a login.
- **A router, now that there are nine addresses.** Every page has its own link and title. Each part loads on demand, so the landing page downloads no chat or clinic code.
- **The pictures on the landing page are real output.** The hero agenda is captured from a local conversation with the offline rules (`capture_hero.py`), and the evaluation page reads the exported report. Nothing is typed by hand.
- **Channel colours are solid:** magenta for the web chat, teal for WhatsApp, slate for the front desk. The first pale tints made every page look flat and were hard to tell apart. An icon and the channel's name (on the block or in the legend) say the same thing, so colour is never the only sign. Yellow stays reserved for your own booking.
- **The landing hero is one app window.** Chat and agenda sit side by side in one frame, and the picked time flies into the agenda. Before, a chat card overlapped the agenda and looked accidental. It is the only large animation, and it is off with reduced motion.
- **The evaluation page draws every test.** 40 dots coloured by category, a chart per category and real conversations with their tool calls. The note that the first run passed 38 stands right next to "40 of 40".
- **Lighthouse is reported in both modes.** On a local production build, mobile, `/` and `/demo` score 99 and 94 with simulated throttling, but 84 each with throttling applied for real. The page draws nothing until its JavaScript has arrived; a prerendered first screen would be the next step.
- **One font, cut to the letters in use.** Archivo went from 103 to 37 kB with `subset_font.py`. The full files stay as a fallback and load only when a visitor types another letter. A new interface language needs its letters added there.
- **Screenshots use the offline rules and a frozen clock.** They can be taken again at any time, at no cost, and look the same. They show the interface, not the quality of the AI: that is what the evaluation is for.
