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
- **"White walls and blue doors":** warm neutrals and a single blue accent. No green and no doodle background, so the chat doesn't look like WhatsApp.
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
