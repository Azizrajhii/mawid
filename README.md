# Mawid · موعد: an AI agent that books appointments by chat

[![Live demo](https://img.shields.io/badge/live%20demo-online-2ea44f)](https://mawid-nu-one.vercel.app)
[![CI](https://github.com/Azizrajhii/mawid/actions/workflows/ci.yml/badge.svg)](https://github.com/Azizrajhii/mawid/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![Mawid demo: a patient asks for a cleaning, picks a slot, confirms, and the booking appears in the clinic's dashboard](portfolio-assets/demo.gif)

**Patients write the way they talk. The agent checks the real agenda, books, moves or cancels the appointment, and the clinic sees it at once.**

The clinic in the demo, *Clinique Dentaire Nour El Ain*, is fictional. So are its staff, prices, address and phone number.

## What it does

- **Acts, not only answers.** It searches free slots, books, reschedules, cancels, and leaves call-back requests for the staff.
- **Speaks four languages:** French, English, Arabic and Tunisian Derja ("n7eb détartrage ghodwa la3chiya").
- **Two channels, one agent:** a web chat, and WhatsApp through the official Cloud API.
- **Answers from the clinic's data.** Prices, hours and policies come from one file. When the answer isn't there, it says so.
- **Careful with health.** It gives no diagnosis and no medication advice. Pain gets the earliest emergency slot, and danger signs get "call 190 (SAMU)".
- **Shows its work.** "How it works" lists the tools the agent used for each message.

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

Lighthouse on the local production build: 100 for performance and 100 for accessibility, on mobile and desktop.

## Stack

| Layer | Choice |
|---|---|
| API | Python 3.12, FastAPI, Server-Sent Events |
| Agent | Gemini `gemini-3.5-flash-lite` with function calling, behind an `LLMProvider` interface |
| Data | SQLAlchemy 2: SQLite locally, Postgres in production |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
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

```powershell
cd backend;  .venv\Scripts\python -m pytest
cd frontend; npx playwright install chromium; npx playwright test
cd ..;       backend\.venv\Scripts\python eval\run_eval.py          # 40 conversations with the real model
```

## Deploy

- **Vercel + Neon, free:** [docs/DEPLOY.md](docs/DEPLOY.md)
- **WhatsApp:** [docs/WHATSAPP.md](docs/WHATSAPP.md), from the Meta account to what a real clinic needs to go live

## Use it for your business

The agent fits any business that takes appointments: a salon, a garage, a law firm, a gym.

1. Replace [`backend/data/clinic.json`](backend/data/clinic.json): staff, working hours, services, prices, holidays and FAQ.
2. Adjust the wording in `backend/app/agent/texts.py`, and the safety rules in `safety.py` if your business isn't medical.
3. Set `DEMO_MODE=0`, so bookings are kept.
4. Rewrite the scenarios in `eval/scenarios.jsonl` for your services, and run the evaluation before going live.

Before real use you also need a login for the dashboard, which is public here because it is a demo. To use an existing calendar (Google Calendar, a clinic system), replace the functions in `scheduling.py`.

## Limitations

- It is a demo: no staff login, no reminders, one clinic.
- On the web, a patient finds a booking only from the browser that made it. On WhatsApp, the phone number is enough.
- The Gemini free tier allows 15 requests a minute. A booking takes about 2.
- Religious holidays depend on the moon: their 2027 dates are estimates.

---

Built by **Aziz Rajhi** · [Portfolio](https://azizrajhii.github.io) · [Upwork](https://www.upwork.com/freelancers/~0133b594276e5c594c) · MIT License
