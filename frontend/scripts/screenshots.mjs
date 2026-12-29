// Portfolio screenshots of a real booking, light and dark, desktop and mobile.
// Usage: BASE_URL=http://127.0.0.1:8078 node scripts/screenshots.mjs [outDir]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8078'
const OUT = process.argv[2] ?? '../portfolio-assets'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
async function flow(device, viewport, theme, pick) {
  const mobile = device === 'mobile'
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  await context.addInitScript((t) => localStorage.setItem('mawid-theme', t), theme)
  const page = await context.newPage()
  page.on('console', (m) => m.type() === 'error' && console.error(device, theme, 'console:', m.text()))
  page.on('pageerror', (e) => console.error(device, theme, 'pageerror:', e.message))
  const shot = async (name) => {
    await page.evaluate(() => scrollTo(0, 0))
    await page.waitForTimeout(700)
    await page.screenshot({ path: `${OUT}/${name}-${device}-${theme}.jpg`, type: 'jpeg', quality: 88 })
  }
  await page.goto(`${BASE}/demo`)
  await page.getByTestId('day-title').waitFor({ state: 'attached' })
  await shot('01-empty')
  await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  await page.getByTestId('slots').waitFor({ timeout: 40_000 })
  await shot('02-slots')
  await page.getByTestId('slots').getByRole('button').nth(pick).click() // the runs are parallel: each takes its own slot
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByTestId('confirm-card').waitFor({ timeout: 40_000 })
  await shot('03-confirm')
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByTestId('booked-card').waitFor()
  await page.waitForTimeout(2600)
  await shot('04-booked')
  await page.getByRole('button', { name: 'What the agent did' }).click()
  await shot('05-steps')
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'See it in the clinic dashboard' }).click()
  await page.getByTestId('your-booking').waitFor()
  await shot('06-dashboard')
  await page.getByRole('link', { name: 'Open it in the agenda' }).click()
  await page.getByTestId('my-visit').waitFor()
  await shot('07-agenda')
  await context.close()
}
await Promise.all([
  flow('desktop', { width: 1440, height: 900 }, 'light', 0),
  flow('desktop', { width: 1440, height: 900 }, 'dark', 1),
  flow('mobile', { width: 390, height: 844 }, 'light', 2),
  flow('mobile', { width: 390, height: 844 }, 'dark', 3),
])
await browser.close()
