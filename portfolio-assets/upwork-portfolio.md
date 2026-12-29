# Upwork portfolio entry: Mawid

## Title
Mawid: an AI agent that books appointments on web chat and WhatsApp

## Hook (first line of the description)
Write "teeth cleaning next week in the morning", pick a time, confirm. The appointment is in the clinic's calendar in under a minute.

## Description

**Problem.** Clinics, salons and garages lose hours to phone calls and messages just to agree on a time. Most chatbots only answer questions. The ones that act can be worse: they promise a slot that is taken, or invent a price.

**Solution.** I built Mawid, an AI agent that does the booking itself:
- It checks the real agenda, then books, moves or cancels the appointment. The clinic's dashboard updates live.
- It understands French, English, Arabic and Tunisian Derja, including dates like "ba3d ghodwa" or "next Thursday".
- The same agent works on a website and on WhatsApp, through the official Cloud API.
- The AI understands the patient, and the code enforces the rules. Two people can't get the same slot, nothing is booked without a clear yes, and every price and time comes from the clinic's data.
- It is careful with health: no diagnosis, the first emergency slot for pain, and the emergency number for danger signs.
- If the AI service is down, simple rules take over and customers can still book.

**Result.** I tested it on 40 scripted conversations with the real AI model:
- 40 of 40 ended as expected.
- 0 double bookings and 0 invented slots or prices.
- 23 of 23 changes were confirmed by the patient first.
- 109 of 109 replies were in the patient's language, in 2.4 s of AI time on average.

**My role.** Everything: the agent and its tools, the scheduling engine, the WhatsApp integration, the React interface, the tests and the evaluation.

**What it can do for you.** Give me your services, prices and opening hours, and the agent can take appointments for your business, on your site or on WhatsApp.

The clinic in the demo is fictional.

Live demo: https://mawid-nu-one.vercel.app · Code: https://github.com/Azizrajhii/mawid

## Skills / tags
AI Agent Development · Function Calling · Gemini API · WhatsApp Business API · Chatbot Development · Python · FastAPI · PostgreSQL · React · TypeScript · Tailwind CSS

## Media order
1. `demo.gif` or `demo.mp4`: a booking from the first message to the dashboard (37 s)
2. `04-booked-desktop-light.jpg`: the booking and the live dashboard
3. `03-confirm-mobile-light.jpg`: the confirmation card on a phone
4. `06-how-it-works-desktop-light.jpg`: the steps the agent took
5. `02-slots-mobile-light.jpg`: slot choices on a phone
6. `04-booked-desktop-dark.jpg`: dark mode
