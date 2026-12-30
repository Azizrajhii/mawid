import { expect, test, type Locator, type Page } from '@playwright/test'

const PHONE = '+216 70 000 000'
const PRICE = '(80 TND)'
const TEXTS = [
  `${PHONE} هو رقم هاتف العيادة ${PRICE}`,
  `اتصل بالعيادة على ${PHONE} لتنظيف الأسنان ${PRICE} في أي وقت`,
  `سعر تنظيف الأسنان ${PRICE} ورقم العيادة ${PHONE}`,
]

/** The characters of `part` as they are painted, left to right, and the number of lines they take. */
const painted = (bubble: Locator, part: string) => bubble.evaluate((el, part) => {
  const box = [...el.querySelectorAll('bdi')].find((b) => b.textContent === part)
  if (!box) return null
  const node = box.firstChild!
  const chars = [...part].map((char, i) => {
    const range = document.createRange()
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    const { left, top } = range.getBoundingClientRect()
    return { char, left, top }
  })
  return { text: chars.toSorted((a, b) => a.left - b.left).map((c) => c.char).join(''), lines: new Set(chars.map((c) => Math.round(c.top))).size }
}, part)

async function answer(page: Page, text: string, trace: object[] = []) {
  await page.route('**/api/chat', (route) => route.fulfill({
    contentType: 'text/event-stream',
    body: `data: ${JSON.stringify({ type: 'final', text, lang: 'ar', cards: [], quick: [], trace, changed: false })}\n\n`,
  }))
  await page.goto('/demo')
  await page.getByLabel('Your message').fill('سؤال')
  await page.getByLabel('Your message').press('Enter')
}

for (const [i, text] of TEXTS.entries()) {
  test(`a phone number and a price stay whole in an Arabic reply (${['start', 'middle', 'end'][i]})`, async ({ page }) => {
    await answer(page, text)
    const bubble = page.locator('.bubble-agent').last()
    await expect(bubble).toHaveText(text)
    expect(await bubble.evaluate((el) => el.textContent)).toBe(text)
    expect(await bubble.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl')
    for (const part of [PHONE, PRICE]) expect(await painted(bubble, part)).toEqual({ text: part, lines: 1 })
  })
}

test('the emergency card keeps its phone number whole too', async ({ page }) => {
  await answer(page, `⚠️ ${TEXTS[1]}`, [{ name: 'safety_check', args: {}, result: '', by: 'code' }])
  await expect(page.getByTestId('emergency')).toContainText(TEXTS[1])
  expect(await painted(page.getByTestId('emergency'), PHONE)).toEqual({ text: PHONE, lines: 1 })
})
