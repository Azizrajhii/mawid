// Portfolio screenshots: every page at 1440 and 390, light, plus dark for /, /demo and /clinic.
// /demo is shown with a real booking and /clinic with that booking highlighted.
// Usage: BASE_URL=http://127.0.0.1:8078 node scripts/screenshots.mjs [outDir]
// For a daytime agenda and scripted replies, start the API with MAWID_NOW=2027-01-13T10:20:00, LLM_PROVIDER=fake and an empty local database.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { atClinicTime } from './clinic-time.mjs'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8078'
const OUT = process.argv[2] ?? '../portfolio-assets'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
async function flow(device, viewport, theme, pick) {
  const mobile = device === 'mobile'
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  await context.addInitScript((t) => localStorage.setItem('mawid-theme', t), theme)
  await atClinicTime(context, BASE)
  const page = await context.newPage()
  page.on('console', (m) => m.type() === 'error' && console.error(device, theme, 'console:', m.text()))
  page.on('pageerror', (e) => console.error(device, theme, 'pageerror:', e.message))
  const shot = async (name) => {
    await page.waitForTimeout(2600) // the arrival marks and the hero animation are over
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: `${OUT}/${name}-${device}-${theme}.jpg`, type: 'jpeg', quality: 88 })
  }
  await page.goto(BASE)
  await shot('01-home')
  await page.goto(`${BASE}/demo`)
  await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  await page.getByTestId('slots').waitFor()
  if (mobile) await page.locator('.day-chip').nth(1).click() // phones show one day at a time
  await page.locator('.stage .time-cell').filter({ visible: true }).nth(pick).click() // the runs are parallel: each takes its own slot
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByTestId('booked-card').waitFor()
  await shot('02-demo-booked')
  await page.getByRole('link', { name: 'See it in the clinic dashboard' }).click()
  await page.getByTestId('your-booking').and(page.locator('[data-state=booked]')).waitFor()
  await shot('03-clinic')
  if (theme === 'light') {
    await page.getByRole('link', { name: 'Open it in the agenda' }).click()
    await page.getByTestId('my-visit').waitFor()
    await shot('04-agenda')
    for (const [name, path] of [['05-patients', 'clinic/patients'], ['06-callbacks', 'clinic/callbacks'], ['07-settings', 'clinic/settings'], ['08-how-it-works', 'how-it-works'], ['09-evaluation', 'evaluation']]) {
      await page.goto(`${BASE}/${path}`)
      await shot(name)
    }
  }
  await context.close()
}
await Promise.all([
  flow('desktop', { width: 1440, height: 900 }, 'light', 0),
  flow('desktop', { width: 1440, height: 900 }, 'dark', 1),
  flow('mobile', { width: 390, height: 844 }, 'light', 0),
  flow('mobile', { width: 390, height: 844 }, 'dark', 1),
])

// The link preview: the hero, a little higher so that the "fictional clinic" line fits.
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto(BASE)
await page.addStyleTag({ content: '.hero-text { padding-top: 1.75rem !important }' })
await page.waitForTimeout(2600)
await page.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 })
await browser.close()
