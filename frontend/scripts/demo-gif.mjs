// Record a real booking as timed frames. Then: python scripts/frames_to_gif.py demo-frames ../portfolio-assets/demo.gif
// For the MP4: python scripts/frames_to_gif.py demo-frames ../portfolio-assets/demo.mp4 (needs ffmpeg).
// Start the API as for screenshots.mjs. Usage: BASE_URL=http://127.0.0.1:8078 node scripts/demo-gif.mjs [framesDir]
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { atClinicTime } from './clinic-time.mjs'

const DIR = resolve(process.argv[2] ?? 'demo-frames')
rmSync(DIR, { recursive: true, force: true })
mkdirSync(DIR, { recursive: true })
const browser = await chromium.launch()
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8078'
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
await atClinicTime(context, BASE)
const page = await context.newPage()
page.on('pageerror', (e) => console.error('pageerror:', e.message))
await page.goto(BASE)

const frames = []
let recording = true
const recorder = (async () => {
  while (recording) {
    const t = Date.now()
    frames.push({ t, buf: await page.screenshot({ type: 'jpeg', quality: 80 }) })
    await page.waitForTimeout(Math.max(0, 150 - (Date.now() - t)))
  }
})()
const pause = (ms) => page.waitForTimeout(ms)

try {
  await pause(4000) // the visit lands in the hero agenda
  await page.getByRole('main').getByRole('link', { name: 'Try the live demo' }).first().click()
  await page.getByTestId('day-title').waitFor()
  await pause(1800)
  await page.getByRole('button', { name: 'Book a teeth cleaning' }).click()
  await page.getByTestId('slots').waitFor()
  await pause(2200)
  await page.getByTestId('slots').getByRole('button').nth(2).click()
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).waitFor()
  await pause(1800)
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByTestId('confirm-card').waitFor()
  await pause(2400)
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByTestId('booked-card').waitFor()
  await pause(3000)
  await page.getByRole('link', { name: 'See it in the clinic dashboard' }).click()
  await page.getByTestId('your-booking').waitFor()
  await pause(4000)
} finally {
  recording = false
  await recorder
  await browser.close()
}
frames.forEach((f, i) => writeFileSync(`${DIR}/${String(i).padStart(4, '0')}_${f.t}.jpg`, f.buf))
console.log(`${frames.length} frames over ${((frames.at(-1).t - frames[0].t) / 1000).toFixed(1)} s`)
