/** Give the browser the API's clock (MAWID_NOW): the chat shows its own date and time. Timers still run. */
export async function atClinicTime(context, base) {
  const { now } = await (await fetch(`${base}/api/dashboard?session_id=clinic-time`)).json()
  await context.clock.setFixedTime(new Date(`${now.slice(0, 19)}+01:00`))
}
