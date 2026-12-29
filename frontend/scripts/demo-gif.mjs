// Record a real booking as timed frames. Then: python scripts/frames_to_gif.py demo-frames ../portfolio-assets/demo.gif
// Usage: BASE_URL=http://127.0.0.1:8078 node scripts/demo-gif.mjs [framesDir]
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const DIR = resolve(process.argv[2] ?? 'demo-frames')
rmSync(DIR, { recursive: true, force: true })
mkdirSync(DIR, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', (e) => console.error('pageerror:', e.message))
await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:8078'}/demo`)
await page.getByTestId('day-title').waitFor()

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
const box = page.getByLabel('Your message')
async function write(text) {
  await box.click()
  await box.pressSequentially(text, { delay: 32 })
  await pause(350)
  await box.press('Enter')
}

try {
  await pause(1300)
  await write("Hi, I'd like a teeth cleaning next week in the morning")
  await page.getByTestId('slots').waitFor()
  await pause(2200)
  await page.getByTestId('slots').getByRole('button').nth(1).click()
  await pause(1600)
  await page.getByRole('button', { name: 'Sami Demo, 20 123 456' }).click()
  await page.getByTestId('confirm-card').waitFor()
  await pause(2200)
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByTestId('my-visit').waitFor()
  await pause(4200)
  await write('9addech el détartrage?')
  await page.getByRole('log').locator('[lang]').last().getByRole('button', { name: /by the agent/ }).waitFor({ timeout: 60_000 }) // the reply is complete
  await pause(2200)
  await page.getByRole('button', { name: 'What the agent did' }).click()
  await pause(3500)
} finally {
  recording = false
  await recorder
  await browser.close()
}
frames.forEach((f, i) => writeFileSync(`${DIR}/${String(i).padStart(4, '0')}_${f.t}.jpg`, f.buf))
console.log(`${frames.length} frames over ${((frames.at(-1).t - frames[0].t) / 1000).toFixed(1)} s`)
