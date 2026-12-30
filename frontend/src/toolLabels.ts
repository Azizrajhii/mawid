/** The agent's tools in plain words. Used by the steps drawer, /how-it-works and /evaluation. */
export const TOOLS: Record<string, { label: string; effect: string }> = {
  list_services: { label: 'Looks up treatments and prices', effect: 'reads' },
  get_clinic_info: { label: 'Looks up clinic information', effect: 'reads' },
  find_slots: { label: 'Searches the agenda for free times', effect: 'reads' },
  book_appointment: { label: 'Books a visit', effect: 'changes, after a yes' },
  find_my_appointments: { label: "Looks up the patient's visits", effect: 'reads' },
  reschedule_appointment: { label: 'Moves a visit', effect: 'changes, after a yes' },
  cancel_appointment: { label: 'Cancels a visit', effect: 'changes, after a yes' },
  handoff_to_human: { label: 'Asks the staff to call back', effect: 'adds a call-back task' },
  safety_check: { label: 'Checks for danger signs and pain', effect: 'run by code' },
}
export const RUN_BY = { model: 'chosen by the AI', code: 'run by code', rules: 'offline rules' }
export const RULES = [
  { risk: 'Two patients get the same time', code: 'The database refuses the second booking.', how: 'Each booking locks its 15-minute blocks for that practitioner. Only one booking can hold a block.' },
  { risk: 'A visit changes without consent', code: 'A booking, move or cancellation waits for a clear yes.', how: 'The AI can only prepare a change. It happens when the patient presses Confirm or writes a yes that the code recognises in the four languages.' },
  { risk: 'A time or price is made up', code: 'Times, prices and dates are checked before the reply is sent.', how: 'Only a slot offered in the same conversation is accepted. A reply with an unknown figure is rewritten.' },
  { risk: 'A patient is in danger', code: 'Recognised danger signs get "call 190 (SAMU)".', how: 'The check runs before the AI answers. It is a list of patterns.' },
]
