import { expect, test, type Page } from '@playwright/test'

let errors: string[]
test.beforeEach(async ({ page }) => {
  errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
})
test.afterEach(() => expect(errors).toEqual([]))

const mobile = () => test.info().project.name === 'mobile'

/** Books any offered slot, or the latest one. */
async function book(page: Page, latest = false) {
  if (!latest) await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  const slots = page.getByTestId('slots').last().getByRole('button')
  await expect(slots.first()).toBeEnabled()
  await (latest ? slots.last() : slots.nth(Math.floor(Math.random() * (await slots.count())))).click()
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByTestId('booked-card')).toBeVisible()
}

test('a visitor books in under 60 seconds and sees it in the dashboard', async ({ page }) => {
  const start = Date.now()
  await book(page)
  if (mobile()) await page.getByRole('button', { name: 'See it in the agenda' }).click()
  const visit = page.getByTestId('my-visit')
  await expect(visit).toBeInViewport()
  await expect(visit).toContainText('Sami Demo')
  expect(Date.now() - start).toBeLessThan(60_000)

  if (mobile()) await page.getByRole('button', { name: 'Chat', exact: true }).click()
  const href = await page.getByRole('link', { name: 'Add to calendar' }).getAttribute('href')
  expect(await (await page.request.get(href!)).text()).toContain('BEGIN:VEVENT')
})

test('an afternoon booking is scrolled into view when the agenda opens', async ({ page }) => {
  await page.getByLabel('Your message').fill('Teeth cleaning next week in the afternoon')
  await page.getByLabel('Your message').press('Enter')
  await book(page, true)
  if (mobile()) await page.getByRole('button', { name: 'See it in the agenda' }).click()
  await expect(page.getByTestId('my-visit')).toBeInViewport({ ratio: 0.9, timeout: 5000 })
})

test('cancelling removes it from the dashboard', async ({ page }) => {
  await book(page)
  await page.getByLabel('Your message').fill('Cancel my appointment')
  await page.getByLabel('Your message').press('Enter')
  await page.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(page.getByTestId('cancelled-card')).toBeVisible()
  await expect(page.getByTestId('my-visit')).toHaveCount(0)
})

test('the drawer shows the tool calls and closes with Escape', async ({ page }) => {
  await page.getByRole('button', { name: '9addech el détartrage?' }).click()
  await expect(page.getByText('80 TND').first()).toBeVisible()
  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.getByTestId('tool-step')).toContainText('list_services')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('danger signs show the 190 notice, pain shows emergency slots', async ({ page }) => {
  const say = async (text: string) => {
    await page.getByLabel('Your message').fill(text)
    await page.getByLabel('Your message').press('Enter')
  }
  await say('My tooth hurts a lot')
  await expect(page.getByTestId('safety')).toBeVisible()
  await expect(page.getByTestId('slots').getByRole('button').first()).toBeEnabled()
  await say("My face is swollen and I can't breathe")
  await expect(page.getByTestId('emergency').getByRole('link', { name: '190 (SAMU)' })).toHaveAttribute('href', 'tel:190')
})

test('a failed message can be sent again, with the tapped slot', async ({ page }) => {
  await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  await page.route('**/api/chat', (route) => route.abort(), { times: 1 })
  await page.getByTestId('slots').getByRole('button').first().click()
  const failure = page.getByRole('log').getByText('No connection to the assistant')
  await expect(failure).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Sami Demo, 20 123 456' })).toBeVisible()
  await expect(failure).toHaveCount(0)
  expect(errors.splice(0)).toEqual([expect.stringContaining('ERR_FAILED')]) // the browser logs the failure we caused
})

test('nothing overflows sideways, in both themes and views', async ({ page }) => {
  await page.getByRole('button', { name: 'Tarifs' }).click()
  await expect(page.getByText('450 TND')).toBeVisible()
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  expect(await fits()).toBe(true)
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  if (mobile()) await page.getByRole('button', { name: 'Clinic dashboard' }).click()
  await expect(page.getByTestId('day-title')).toBeVisible()
  await page.getByRole('button', { name: 'Next week' }).click()
  expect(await fits()).toBe(true)
})
