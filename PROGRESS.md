# Progress

**Status:** the code is finished and tested on this computer. **It is not online yet:** that needs a Vercel and a Neon account. See "Needs Aziz".

## Done
| Phase | Result |
|---|---|
| 1. Scaffold | Python 3.12, Node 22, git, `/api/health` |
| 2. Clinic data and scheduling | All booking rules in code, with a test where 8 bookings race for one slot |
| 3. Agent | 8 tools, 4 languages, confirmation and safety in code, offline rules as a safety net |
| 4. Web API | Chat (SSE), dashboard, calendar file, nightly reset |
| 5. Frontend | Chat and live dashboard, light and dark, 1440 and 390 px. Lighthouse 100 for performance and accessibility |
| 6. WhatsApp | Webhook, signature, sending, tested with fake payloads |
| 7. Evaluation | 40/40 with the real model, all targets met ([report](eval/report.md)) |
| 8. Hardening | Rate limits, validation, injection tests, no personal data in logs |
| 9. Deployment | Configuration and guide ready, **not deployed** |
| 10. Portfolio assets | Screenshots, GIF, MP4 and texts in `portfolio-assets/` |
| 11. GitHub | Public repository, README, CI |

## Not verified
- **The build on Vercel.** The entry point was tested with Vercel's settings on a real Postgres, but the first real deployment may need an adjustment.
- **A real WhatsApp exchange.** No tokens were available, so there is no WhatsApp screenshot either.
- **Derja and Arabic wording.** Please read the sentences in `backend/app/agent/texts.py`: a native speaker should approve them.

## Known issues
- The Gemini free tier allows 15 requests a minute. Beyond that the offline rules answer: booking works, but they understand less.
- Gemini is sometimes slow or unavailable. A request is cut after 20 s, then the next option is tried.
- Emergency detection is a list of patterns, so an unusual wording can be missed.
- The dashboard has no login. That is fine for a demo, not for a real clinic.

## Needs Aziz
1. **Put it online** (about 15 minutes): follow [docs/DEPLOY.md](docs/DEPLOY.md).
2. **Add the live link** in `README.md` (the badge), `portfolio-assets/upwork-portfolio.md` and `portfolio-card.md`.
3. **Optional, WhatsApp:** follow [docs/WHATSAPP.md](docs/WHATSAPP.md), then take a screenshot of a real conversation.
4. **Publish the project** on Upwork and on azizrajhii.github.io with the texts and images from `portfolio-assets/`.
