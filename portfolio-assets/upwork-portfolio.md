# Upwork portfolio entry: Mawid

## Title
Mawid: an AI agent that books clinic appointments by chat

## Hook (first line of the description)
A patient writes at 21:40. By the time your front desk opens, the visit is already in the agenda.

## Description

**The problem.** Your front desk spends its day agreeing on times by phone and message. When it is closed, at lunch or on Sunday, patients wait, or they call another clinic. Most chatbots only answer questions. The ones that book can be worse: they promise a time that is taken, or invent a price.

**What I built.** Mawid is an AI agent that does the booking itself, and shows your team the result.

For your patients:
- They write as they speak, in French, English, Arabic or Tunisian Derja.
- They see free times from the real agenda, pick one and confirm. In the demo it takes four taps.
- They can move or cancel a visit the same way.

For your front desk:
- A dashboard with today's visits, the week and the latest bookings.
- A day and week agenda for each practitioner.
- A patient list with visit history.
- A call-back list for the questions a person should answer.

Rules the AI cannot skip, because the code enforces them:
- Two patients never get the same time.
- Nothing is booked, moved or cancelled without a clear yes.
- Prices and times come from your data, not from the AI.
- No diagnosis. Recognised danger signs get the emergency number.

**How it was tested.** 40 scripted conversations in four languages with the real AI model. The first run passed 38. I fixed what failed, and the final run passed 40 of 40, with 0 double bookings and 0 invented times or prices. These conversations also helped tune the agent, so they show that the rules hold, not how it will do with every patient.

**WhatsApp.** The same agent also works through the official WhatsApp Cloud API. That part is built and tested with simulated messages, and it is not connected on the public demo.

**My role.** Everything: the agent, the booking engine, the design and code of the nine pages, the tests and the evaluation.

**For your clinic.** Send me your services, prices, opening hours and practitioners. I set up the agent with your data and add what a real clinic needs, such as a staff login and reminders. It also fits other businesses that take appointments, such as salons and garages.

The clinic, its staff and its patients in the demo are fictional.

Demo: https://mawid-nu-one.vercel.app · Code: https://github.com/Azizrajhii/mawid

## Skills / tags
AI Agent Development · Chatbot Development · Function Calling · Gemini API · WhatsApp Business API · Python · FastAPI · PostgreSQL · React · TypeScript · Tailwind CSS

## Media order
1. `demo.mp4` or `demo.gif`: from the home page to a booking in four taps, then the clinic's dashboard (23 s)
2. `03-clinic-desktop-light.jpg`: the clinic's dashboard with the new booking
3. `02-demo-booked-mobile-light.jpg`: the booked visit on a phone
4. `04-agenda-desktop-light.jpg`: the agenda of the three practitioners
5. `09-evaluation-desktop-light.jpg`: the test results
6. `01-home-desktop-light.jpg`: the home page
7. `03-clinic-desktop-dark.jpg`: dark mode

Caption for the video and the screenshots: "Local copy with sample data. Replies in this recording come from the built-in offline rules, not from the AI model."

## Before publishing
Check that the demo link shows this version (nine pages, home page at `/`).
