import { createBrowserRouter, type RouteObject } from 'react-router'
import { chunks } from './chunks'
import { LoadError, RootLayout } from './RootLayout'
import { Landing } from './pages/Landing'
import { NotFound } from './pages/NotFound'

/** Every route carries its own title and description; RootLayout writes them into the page. */
export interface PageMeta { title: string; description: string }
const meta = (title: string, description: string): { handle: PageMeta } => ({ handle: { title, description } })

const clinic = (page: 'Dashboard' | 'Agenda' | 'Patients' | 'Callbacks' | 'Settings') => async () => ({ Component: (await chunks.clinic())[page] })

const pages: RouteObject[] = [
  { index: true, Component: Landing, ...meta('Mawid: an AI agent that books clinic appointments', 'Patients book by chat in French, English, Arabic or Derja, day and night. Try the live demo with a fictional dental clinic.') },
  { path: 'demo', lazy: async () => ({ Component: (await chunks.demo()).Demo }), ...meta('Book a visit by chat, live demo, Mawid', 'Try Mawid as a patient. Ask for a visit, pick a time and confirm. No account, fictional clinic, nothing real is booked.') },
  {
    path: 'clinic',
    lazy: async () => ({ Component: (await chunks.clinic()).Shell }),
    children: [
      { index: true, lazy: clinic('Dashboard'), ...meta('Clinic dashboard, Mawid', "What the clinic sees: today's visits, new bookings and call-backs. Fictional demo data with masked names.") },
      { path: 'agenda', lazy: clinic('Agenda'), ...meta('Agenda, Mawid', 'Day and week agenda for the three practitioners of the fictional demo clinic.') },
      { path: 'patients', lazy: clinic('Patients'), ...meta('Patients, Mawid', 'Masked list of fictional patients with their visit history.') },
      { path: 'callbacks', lazy: clinic('Callbacks'), ...meta('Call-backs, Mawid', 'People the agent passed on to the clinic staff, in a fictional demo.') },
      { path: 'settings', lazy: clinic('Settings'), ...meta('Settings: what the agent knows, Mawid', 'Opening hours, services, prices and FAQ of the fictional clinic. The agent only answers from this data.') },
    ],
  },
  { path: 'how-it-works', lazy: async () => ({ Component: (await chunks.how()).HowItWorks }), ...meta('How it works: AI proposes, code decides, Mawid', 'What the AI does, what the code controls: tools, rules, safety, privacy and WhatsApp.') },
  { path: 'evaluation', lazy: async () => ({ Component: (await chunks.evaluation()).Evaluation }), ...meta('Evaluation: 40 test conversations, Mawid', 'Results of 40 scripted conversations in four languages, what failed first, and what the test does not prove.') },
  { path: '*', Component: NotFound, ...meta('Page not found, Mawid', 'This page does not exist. Go to the Mawid home page or try the live demo.') },
]

export const router = createBrowserRouter([
  { Component: RootLayout, HydrateFallback: () => null, children: [{ ErrorBoundary: LoadError, children: pages }] },
])
