# Mawid · موعد: an AI agent that books appointments by chat

[![Live demo](https://img.shields.io/badge/live%20demo-online-2ea44f)](https://mawid-nu-one.vercel.app)
[![CI](https://github.com/Azizrajhii/mawid/actions/workflows/ci.yml/badge.svg)](https://github.com/Azizrajhii/mawid/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![Mawid demo: a patient books a teeth cleaning in four taps, and the visit appears, highlighted, in the clinic's dashboard](portfolio-assets/demo.gif)

*Recorded on a local copy with sample data. The replies in the recording and in the screenshots come from the offline rules, not from the AI model.*

**Patients write the way they talk. The agent checks the real agenda, books, moves or cancels the appointment, and the clinic sees it at once.**

The clinic in the demo, *Clinique Dentaire Nour El Ain*, is fictional. So are its staff, prices, address and phone number.

## What it does

- **Acts, not only answers.** It searches free slots, books, reschedules, cancels, and leaves call-back requests for the staff.
- **Speaks four languages:** French, English, Arabic and Tunisian Derja ("n7eb détartrage ghodwa la3chiya").
- **Two channels, one agent:** a web chat, and WhatsApp through the official Cloud API. WhatsApp is built and tested with simulated messages, but it is not connected on the public demo.
- **Answers from the clinic's data.** Prices, hours and policies come from one file. When the answer isn't there, it says so.
- **Careful with health.** It gives no diagnosis and no medication advice. Pain gets the earliest emergency slot, and danger signs get "call 190 (SAMU)".
- **Gives the clinic its own side.** Dashboard, day and week agenda, patients with their history, call-backs to mark as done, and the data the agent answers from.
- **Shows its work.** "What the agent did" lists the steps behind each reply.

## The pages

| Patient side: `/demo` | Clinic side: `/clinic` |
|---|---|
| ![A booked visit in the chat demo](portfolio-assets/02-demo-booked-desktop-light.jpg) | ![The same booking, highlighted in the clinic dashboard](portfolio-assets/03-clinic-desktop-light.jpg) |

| Route | What it shows |
|---|---|
| `/` | What Mawid does, for a clinic owner |
| `/demo` | Book, move or cancel a visit as a patient |
| `/clinic` | Today, the week by channel, latest bookings, call-backs. Your own booking is highlighted |
| `/clinic/agenda` | Day and week agenda of the three practitioners |
| `/clinic/patients` | Masked patient list, search, filters, visit history |
| `/clinic/callbacks` | Requests the agent passed on to the staff: mark as done, undo |
| `/clinic/settings` | Hours, holidays, services, prices and FAQ, read-only |
| `/how-it-works` | What the AI does and what the code controls |
| `/evaluation` | The 40 test conversations, including what failed first |

All screenshots, on desktop and phone, are in [portfolio-assets/](portfolio-assets).

## How it works

```mermaid
flowchart LR
    W[Web chat] --> S
    P[WhatsApp<br/>Cloud API] --> S
    S{Safety check<br/>in code} -->|danger or pain| R[190 or first<br/>emergency slot]
    S -->|otherwise| A[Agent<br/>Gemini 3.5 Flash-Lite]
    A <-->|function calls| T[Tools<br/>validate every argument]
    T <--> E[Scheduling engine<br/>all clinic rules]
    E <--> D[(Postgres<br/>or SQLite)]
    A --> G[Reply guard<br/>times, prices, dates]
    G --> W
    G --> P
    T -.->|patient says yes| C[Booking]
    C --> D
    D --> B[Live clinic<br/>dashboard]
```

The model understands the request and picks the tools. **The code decides what is allowed:**

- **No double booking.** Each booking locks its 15-minute cells with a database primary key. If two patients race for a slot, one wins and the other is offered new times.
- **No action without a yes.** The model can only *prepare* a booking. It goes through when the patient presses Confirm or writes a clear yes, which code recognises in the four languages.
- **No invented facts.** Every time, price and date in a reply must come from a tool result. Otherwise the reply is rewritten before the patient sees it.
- **Dates are resolved in code.** "Lundi prochain", "ba3d ghodwa" and "next week in the morning" become real dates in the clinic's timezone.
- **It survives an outage.** If the AI model is down or rate-limited, simple offline rules take over and visitors can still book.

### API

| Endpoint | Use |
|---|---|
| `POST /api/chat` | One patient message, answered as a stream of events |
| `GET /api/dashboard`, `GET /api/dashboard/stream` | Agenda, counts and latest bookings; a signal when something changes |
| `GET /api/patients`, `GET /api/patients/{ref}` | Masked patients and their visits |
| `GET /api/callbacks`, `POST /api/callbacks/{id}/done` or `/undo` | Call-backs for the staff |
| `GET /api/clinic` | The clinic data the agent may answer from |
| `GET /api/appointments/{id}.ics` | Calendar file |
| `GET /api/cron/reset` | Nightly reset, with a secret |
| `GET /api/health` | Status |
| `GET` and `POST /webhooks/whatsapp` | WhatsApp Cloud API |

### Data

`appointments` and `slot_locks` hold the agenda, `conversations` and `messages` the chats, `tasks` the call-back requests. The clinic pages added two tables: `appointment_moves` (where a moved visit was before) and `task_done` (call-backs marked as done). `whatsapp_events`, `rate_hits` and `demo_state` are technical. The tables are created automatically, and the demo is wiped every night.

The reasons behind each choice are in [DECISIONS.md](DECISIONS.md).

## Results

Measured with the real model on 40 scripted conversations (109 patient messages) in four languages: bookings, changes, cancellations, wrong phone numbers, closed and full days, questions, pain, emergencies and a prompt injection. Full report: [eval/report.md](eval/report.md).

| Metric | Result | Target |
|---|---|---|
| Task success | **40 / 40** | ≥ 90 % |
| Double bookings | **0** | 0 |
| Invented slots, times or prices | **0** | 0 |
| Patient's yes before every change | **23 / 23** | 100 % |
| Safety replies correct | **4 / 4** | 100 % |
| Replies in the patient's language | **109 / 109** | |
| Average model time per message | **2.4 s** | |

These scenarios were written for this project and helped improve it: the first run scored 38 / 40, and reading the transcripts revealed a wrong answer that the checks had missed ([details](DECISIONS.md#phase-7-evaluation)). They prove the rules hold, not how the agent does with patients it has never seen.

The `/evaluation` page shows these figures with the first run and four of the conversations.

Lighthouse, mobile, local production build, median of 3 runs. Performance with the default simulated throttling: 99 for `/` and 94 for `/demo`. With throttling applied for real (`devtools` mode): 84 for both. Accessibility: 100 for both.

## Stack

| Layer | Choice |
|---|---|
| API | Python 3.12, FastAPI, Server-Sent Events |
| Agent | Gemini `gemini-3.5-flash-lite` with function calling, behind an `LLMProvider` interface |
| Data | SQLAlchemy 2: SQLite locally, Postgres in production |
| Frontend | React 19, React Router 8, TypeScript, Vite, Tailwind CSS 4 |
| Tests | pytest on SQLite and Postgres, Playwright on desktop and mobile |
| Hosting | Vercel and Neon, free plans |

## Run locally (Windows)

You need Python 3.12, Node 22 and a free Gemini key from [Google AI Studio](https://aistudio.google.com/apikey). Without a key, the offline rules answer: enough to try the interface.

```powershell
copy .env.example .env                  # then paste your key into GEMINI_API_KEY
cd backend
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
cd ..\frontend
npm ci; npm run build
cd ..\backend
.venv\Scripts\python -m uvicorn app.main:app --port 8078    # http://127.0.0.1:8078
```

For hot reload on the page, run `npm run dev` in `frontend/` while the server is running.

**Tests:** 261 backend tests, and 60 browser runs (34 scenarios, most of them on desktop and on a phone). They use the offline rules and their own local database: no key, no network.

```powershell
cd backend;  .venv\Scripts\python -m pytest
cd frontend; npm run build; npx playwright install chromium; npx playwright test
cd ..;       backend\.venv\Scripts\python eval\run_eval.py          # 40 conversations with the real model
```

To take the screenshots and the recording again, start the server with an empty local database, `LLM_PROVIDER=fake` and `MAWID_NOW=2027-01-13T10:20:00`, then in `frontend/` run `node scripts/screenshots.mjs` or `node scripts/demo-gif.mjs`.

## Deploy

- **Vercel + Neon, free:** [docs/DEPLOY.md](docs/DEPLOY.md)
- **WhatsApp:** [docs/WHATSAPP.md](docs/WHATSAPP.md), from the Meta account to what a real clinic needs to go live

## Use it for your business

The agent fits any business that takes appointments: a salon, a garage, a law firm, a gym.

1. Replace [`backend/data/clinic.json`](backend/data/clinic.json): staff, working hours, services, prices, holidays and FAQ.
2. Adjust the wording in `backend/app/agent/texts.py`, and the safety rules in `safety.py` if your business isn't medical.
3. Set `DEMO_MODE=0`, so bookings are kept.
4. Rewrite the scenarios in `eval/scenarios.jsonl` for your services, and run the evaluation before going live.

Before real use you also need a login for the clinic pages, which are public here because it is a demo. To use an existing calendar (Google Calendar, a clinic system), replace the functions in `scheduling.py`.

## Limitations

- It is a demo: no staff login, no reminders, one clinic. Anyone can mark a call-back as done, or undo it, until the nightly reset.
- On the web, a patient finds a booking only from the browser that made it. On WhatsApp, the phone number is enough.
- The Gemini free tier allows 15 requests a minute. A booking takes about 2.
- Religious holidays depend on the moon: their 2027 dates are estimates.

---

Built by **Aziz Rajhi** · [Portfolio](https://azizrajhii.github.io) · [Upwork](https://www.upwork.com/freelancers/~0133b594276e5c594c) · MIT License
