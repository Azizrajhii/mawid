import { expect, test, type Page } from '@playwright/test'
import evaluation from '../src/data/evaluation.json' with { type: 'json' }
import { asNewVisitor } from './visitor'

test.beforeEach(async ({ page }) => asNewVisitor(page))
const desktop = () => test.info().project.name === 'desktop'
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

test('the test dots are one tab stop, then the arrow keys', async ({ page }) => {
  await page.goto('/evaluation')
  const dots = page.getByTestId('scenario-dots').getByRole('button')
  const detail = page.getByTestId('dot-detail')
  await expect(dots).toHaveCount(evaluation.total)
  await expect(page.locator('[data-testid=scenario-dots] button[tabindex="0"]')).toHaveCount(1)

  await dots.first().focus()
  await expect(detail).toContainText('Passed')
  const row = await dots.evaluateAll((all) => all.filter((d) => (d as HTMLElement).offsetTop === (all[0] as HTMLElement).offsetTop).length)
  for (const [key, index] of [['ArrowRight', 1], ['ArrowDown', 1 + row], ['ArrowLeft', row], ['ArrowUp', 0], ['ArrowUp', 0], ['End', evaluation.total - 1], ['ArrowRight', evaluation.total - 1], ['Home', 0]] as const) {
    await page.keyboard.press(key)
    await expect(dots.nth(index)).toBeFocused()
  }
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-testid=scenario-dots] :focus')).toHaveCount(0)
})

test('the evaluation chart and dots show the numbers of the evaluation file', async ({ page }) => {
  await page.goto('/evaluation')
  const rows = page.getByTestId('category-chart').locator('tr:has(th[scope=row])')
  await expect(rows).toHaveCount(evaluation.categories.length)
  const shown = await rows.locator('td:last-child').allTextContents()
  expect(shown.toSorted()).toEqual(evaluation.categories.map((c) => `${c.passed} of ${c.total}`).toSorted())
  const names = await page.getByTestId('scenario-dots').getByRole('button').evaluateAll((all) => all.map((d) => d.getAttribute('aria-label')!.split(',')[0]))
  expect(names.toSorted()).toEqual(evaluation.scenarios.map((s) => s.id).toSorted())
  await expect(page.getByText(`The first run with the AI model passed ${evaluation.firstPassed}. These conversations also helped tune the agent.`)).toBeVisible()
})

test('the hero ends with the booking on the first screen, without motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  if (!desktop()) await page.setViewportSize({ width: 390, height: 664 })
  await page.goto('/')
  const block = page.locator('.scene .visit[data-mine]')
  await expect(block).toBeVisible()
  await expect(block).toHaveCSS('opacity', '1')
  const { y, height } = (await block.boundingBox())!
  expect(y + height).toBeLessThanOrEqual(desktop() ? 900 : 640)
})

for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
  test(`on /demo the day sits right under the step card, and keeps its place in every step (${width}x${height})`, async ({ page }) => {
    test.skip(!desktop(), 'phones show the day in a dock')
    await page.setViewportSize({ width, height })
    await page.goto('/demo')
    const days: string[] = []
    const check = async (step: string) => {
      await page.waitForTimeout(500) // the one resize
      const card = await box(page, '.step-card'), day = await box(page, '.stage-strip')
      const gap = day.y - card.y - card.height
      expect(gap, `${step} at ${width}`).toBeGreaterThanOrEqual(12)
      expect(gap, `${step} at ${width}`).toBeLessThanOrEqual(48)
      return [day.y, day.height].map(Math.round).join()
    }
    await check('start')
    await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
    await expect(page.getByTestId('slots').last().getByRole('button').first()).toBeEnabled()
    days.push(await check('slots'))
    await page.getByTestId('slots').last().getByRole('button').nth(1).click()
    await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).waitFor()
    days.push(await check('name'))
    await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
    await page.getByRole('button', { name: 'Confirm', exact: true }).waitFor()
    days.push(await check('confirm'))
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect(page.getByTestId('booked-card')).toBeVisible()
    days.push(await check('booked'))
    expect(new Set(days).size, days.join(' | ')).toBe(1)
  })
}

test('the clinic numbers and their bars are the numbers of the API, also with another week in the agenda', async ({ page }) => {
  const agree = async () => {
    const { kpis, today_list, today } = await (await page.request.get('/api/dashboard')).json()
    const { week } = await (await page.request.get(`/api/dashboard?day=${kpis.week.from}`)).json()
    if (today_list.length) await expect(page.getByTestId('kpi-today')).toContainText(String(kpis.visits_today))
    const hours = await page.getByTestId('kpi-today').locator('p.sr-only').allTextContents()
    expect([...hours.join().matchAll(/, (\d+) visit/g)].reduce((sum, m) => sum + Number(m[1]), 0), 'visits by hour').toBe(kpis.visits_today)
    await expect(page.getByTestId('kpi-week').locator('.type-time')).toHaveText(String(kpis.week.total))
    await expect(page.getByRole('list', { name: 'Visits by day' }).getByRole('listitem')).toHaveCount(6)
    const counts = async (inside: string) => (await page.getByTestId(inside).locator('.mini-bars > div > b').allTextContents()).map(Number)
    const open = week.filter((d: { closed: unknown }) => !d.closed).map((d: { count: number }) => d.count)
    expect(await counts('kpi-week')).toEqual(open)
    expect(open.reduce((a: number, b: number) => a + b, 0), today).toBe(kpis.week.total)
    for (const channel of ['web', 'whatsapp', 'desk']) await expect(page.getByTestId(`kpi-${channel}`)).toContainText(String(kpis.week[channel]))
  }
  await page.goto('/clinic')
  await agree()

  await page.goto('/demo')
  await page.getByLabel('Your message').fill('Teeth cleaning next week in the afternoon')
  await page.getByLabel('Your message').press('Enter')
  await page.getByTestId('slots').last().getByRole('button').last().click()
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByRole('link', { name: 'See it in the clinic dashboard' }).click()
  await expect(page.getByTestId('your-booking')).toBeVisible()
  await agree()
})
