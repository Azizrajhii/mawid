import { expect, test, type Page } from '@playwright/test'
import { asNewVisitor } from './visitor'

let errors: string[]
test.beforeEach(async ({ page }) => {
  await asNewVisitor(page)
  errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors).toEqual([]))

async function say(page: Page, text: string) {
  await page.getByLabel('Your message').fill(text)
  await page.getByLabel('Your message').press('Enter')
}
async function book(page: Page) {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  await page.getByTestId('slots').getByRole('button').first().click()
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByTestId('booked-card')).toBeVisible()
}
const seeIt = (page: Page) => page.getByRole('link', { name: 'See it in the clinic dashboard' }).click()

test('the booking from the demo is highlighted in the clinic, only for its visitor', async ({ page, browser }) => {
  await book(page)
  await seeIt(page)
  const mine = page.getByTestId('your-booking')
  await expect(mine).toHaveAttribute('data-state', 'booked')
  await expect(mine).toContainText('Your booking')
  await expect(page.getByTestId('my-visit')).toContainText('Sami Demo')
  await expect(page.getByTestId('feed-row').first()).toContainText('Yours')
  await page.reload()
  await expect(mine).toHaveAttribute('data-state', 'booked')

  const stranger = await (await browser.newContext()).newPage()
  await stranger.goto(page.url())
  await expect(stranger.getByTestId('your-booking')).toHaveAttribute('data-state', 'missing')
  await expect(stranger.getByRole('main')).not.toContainText('Sami')
  await stranger.context().close()

  await mine.getByRole('link', { name: 'Open it in the agenda' }).click()
  await expect(page.getByTestId('my-visit')).toBeInViewport()
  const visit = page.getByTestId('my-visit').getByRole('button')
  await visit.click()
  await expect(page.getByRole('dialog')).toContainText('Sami Demo')
  await expect(page.getByTestId('visit-history')).toContainText('Booked for')
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(visit).toBeFocused()
})

test('a move and a cancellation in the chat reach the dashboard, and the chat is still there', async ({ page }) => {
  await book(page)
  await say(page, 'Move my appointment')
  const slots = page.getByTestId('slots').last().getByRole('button')
  await expect(slots.first()).toBeEnabled()
  await slots.first().click()
  await page.getByRole('button', { name: /^(Confirm|Yes, move it)$/ }).click()
  await expect(page.getByTestId('rescheduled-card')).toBeVisible()
  await seeIt(page)
  await expect(page.getByTestId('your-booking')).toHaveAttribute('data-state', 'moved')
  await page.goBack()
  await expect(page.getByRole('log')).toContainText('Move my appointment')
  await say(page, 'Cancel my appointment')
  await page.getByRole('button', { name: 'Yes, cancel' }).click()
  await expect(page.getByTestId('cancelled-card')).toBeVisible()
  await page.goForward()
  await expect(page.getByTestId('your-booking')).toHaveAttribute('data-state', 'cancelled')
})

test('a call-back is marked as done, stays done after a reload, and can be undone', async ({ page }) => {
  await page.goto('/clinic/callbacks')
  const row = page.getByTestId('callback-row').first()
  await row.getByRole('button', { name: /^Mark as done/ }).click()
  await expect(row).toContainText(/Done \d\d:\d\d/)
  await expect(row.getByRole('button', { name: /^Undo/ })).toBeFocused() // the keyboard stays where it was
  const reason = (await row.locator('[dir=auto]').textContent())!
  await page.reload()
  const same = page.getByTestId('callback-row').filter({ hasText: reason })
  await expect(same).toContainText(/Done \d\d:\d\d/)
  await same.getByRole('button', { name: /^Undo/ }).click()
  await expect(same.getByRole('button', { name: /^Mark as done/ })).toBeVisible()
  await page.reload()
  await expect(same.getByRole('button', { name: /^Mark as done/ })).toBeVisible()
})

test('opening a visit leaves the agenda where it is', async ({ page }) => {
  await page.goto('/clinic/agenda')
  await expect(page.getByRole('link', { name: /^Call-backs \d+ open$/ }).filter({ visible: true })).toBeVisible()
  const visit = page.locator('.grid-visit button').filter({ visible: true }).first()
  await visit.waitFor()
  const before = await page.evaluate(() => scrollY)
  await visit.evaluate((el) => (el as HTMLElement).click())
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => scrollY)).toBe(before)
})

test('patients can be searched, and an empty result can be cleared', async ({ page }) => {
  await page.goto('/clinic/patients')
  await expect(page.getByTestId('patient-row').first()).toBeVisible()
  await page.getByLabel('Search patients').fill('zzzz')
  await expect(page.getByRole('heading', { name: 'No patient matches' })).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: 'Clear search' }).last().click()
  await page.getByTestId('patient-row').first().getByRole('button').click()
  await expect(page.getByRole('dialog').getByTestId('visit-history').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page).not.toHaveURL(/patient=/)
})
