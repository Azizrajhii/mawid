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

for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
  test(`when someone else takes the time first, the new times fill the card and the day stays (${width}x${height})`, async ({ page, browser }) => {
    test.skip(!desktop(), 'phones show one day at a time')
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, extraHTTPHeaders: { 'x-forwarded-for': `other-${test.info().testId}-${Date.now()}` } })
    const other = await context.newPage()
    // A quiet weekday two months ahead: the other times offered are then on that same day, the case with the most in one card.
    const date = new Date(Date.now() + 56 * 86_400_000)
    while (date.getDay() !== 3) date.setDate(date.getDate() + 1)
    const wish = `Teeth cleaning on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`
    const ready = async (p: Page, slot?: string) => {
      await p.setViewportSize({ width, height })
      await p.goto('/demo')
      await p.getByLabel('Your message').fill(wish)
      await p.getByLabel('Your message').press('Enter')
      const cells = p.getByTestId('slots').last().getByRole('button')
      const cell = slot ? p.getByTestId('slots').last().getByRole('button', { name: slot }) : cells.first()
      const name = (await cell.getAttribute('aria-label'))!
      await cell.click()
      await p.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
      await p.getByRole('button', { name: 'Confirm', exact: true }).waitFor()
      return name
    }
    const slot = await ready(page)
    await ready(other, slot)
    await page.waitForTimeout(500) // the one resize
    const day = async () => { const b = await box(page, '.stage-strip'); return [b.x, b.y, b.width, b.height].map(Math.round) }
    const before = await day()

    await other.getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect(other.getByTestId('booked-card')).toBeVisible()
    await context.close()
    await page.getByRole('button', { name: 'Confirm', exact: true }).click()
    await expect(page.getByRole('log').getByText('that slot has just been taken')).toBeVisible()
    const cells = page.getByTestId('slots').last().getByRole('button')
    await expect(cells.first()).toBeEnabled()
    await page.waitForTimeout(500)
    expect(await cells.count()).toBeGreaterThanOrEqual(3)

    expect(await day()).toEqual(before)
    const spill = await cells.evaluateAll((all) => all.flatMap((cell) => {
      const c = cell.getBoundingClientRect()
      return [...cell.children].filter((x) => { const r = x.getBoundingClientRect(); return r.right > c.right + 0.5 || r.bottom > c.bottom + 0.5 || x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0 }).map((x) => `${cell.ariaLabel}: ${x.textContent}`)
    }))
    expect(spill).toEqual([])
    const card = await box(page, '.step-card')
    const rights = await cells.evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().right))
    expect(card.x + card.width - Math.max(...rights)).toBeLessThanOrEqual(24)
  })
}

test('the safety replies can be read, in both themes', async ({ page }) => {
  for (const [message, card] of [['I have a strong toothache', 'safety'], ["My face is swelling fast and I can't breathe well", 'emergency']]) {
    for (const colorScheme of ['light', 'dark']) {
      await page.goto('/')
      await page.evaluate((theme) => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem('mawid-theme', theme) }, colorScheme)
      await page.goto('/demo')
      await page.getByLabel('Your message').fill(message)
      await page.getByLabel('Your message').press('Enter')
      const contrast = await page.getByTestId(card).last().evaluate((e) => {
        const canvas = document.createElement('canvas').getContext('2d')!
        const light = (color: string) => {
          canvas.fillStyle = color
          canvas.fillRect(0, 0, 1, 1)
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
          return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05
        }
        const { color, backgroundColor } = getComputedStyle(e)
        const [a, b] = [light(color), light(backgroundColor)]
        return Math.max(a, b) / Math.min(a, b)
      })
      expect(contrast, `${card}, ${colorScheme}`).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('at 200% text size no page scrolls sideways', async ({ page, context }) => {
  await (await context.newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32 } }) // the browser's own setting
  for (const path of ['/', '/demo', '/how-it-works', '/evaluation', '/clinic', '/clinic/agenda', '/clinic/patients', '/clinic/callbacks', '/clinic/settings']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(page.viewportSize()!.width)
  }
})

test('an Arabic booking keeps the card at one height', async ({ page, isMobile }) => {
  test.skip(isMobile, 'on phones the panel follows its content')
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('/demo')
  await page.getByLabel('Your message').fill('أريد موعدا لتنظيف الأسنان')
  await page.getByLabel('Your message').press('Enter')
  const cell = page.getByTestId('slots').last().getByRole('button').first()
  await expect(cell).toBeEnabled()
  const height = () => page.locator('.step-card').evaluate((e) => Math.round(e.getBoundingClientRect().height))
  const start = await height()
  await cell.click()
  await page.locator('.panel-step').getByRole('button', { name: 'Sami Demo' }).click()
  await expect(page.getByTestId('confirm-card')).toBeVisible()
  expect(await height()).toBe(start)
  await page.getByTestId('confirm-card').getByRole('button').first().click()
  await expect(page.getByTestId('booked-card')).toBeVisible()
  expect(await height()).toBe(start)
})

test("with a larger browser font every page opens on its title", async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'sets its own desktop sizes')
  test.setTimeout(180_000)
  const cdp = await context.newCDPSession(page)
  for (const font of [20, 24, 32]) {
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: font } })
    for (const width of [1100, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/', '/demo', '/how-it-works', '/evaluation', '/clinic', '/clinic/agenda', '/clinic/patients', '/clinic/callbacks', '/clinic/settings']) {
        await page.goto(path)
        await page.waitForLoadState('networkidle') // with its data
        const at = `${path}, font ${font}, ${width} px wide`
        const title = await page.locator('h1:visible').boundingBox()
        expect(title!.y + title!.height, at).toBeLessThanOrEqual(900)
        expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width)
      }
    }
  }
})
