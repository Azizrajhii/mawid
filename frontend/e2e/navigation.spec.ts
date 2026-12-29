import { expect, test } from '@playwright/test'

const ROUTES: [path: string, title: RegExp, h1: RegExp][] = [
  ['/', /books clinic appointments/, /answers and books appointments/],
  ['/demo', /Book a visit by chat/, /./],
  ['/how-it-works', /How it works/, /The AI proposes/],
  ['/evaluation', /Evaluation/, /40 of 40/],
  ['/clinic', /Clinic dashboard/, /^Dashboard$/],
  ['/clinic/agenda', /Agenda/, /^Agenda$/],
  ['/clinic/patients', /Patients/, /^Patients$/],
  ['/clinic/callbacks', /Call-backs/, /^Call-backs$/],
  ['/clinic/settings', /Settings/, /^Settings$/],
]

let errors: string[]
test.beforeEach(({ page }) => {
  errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors).toEqual([]))

test('every route opens by its address, with its own title and description', async ({ page }) => {
  const seen = new Set<string>()
  for (const [path, title, h1] of ROUTES) {
    await page.goto(path)
    await expect(page).toHaveTitle(title)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(h1)
    seen.add(await page.title()).add((await page.locator('meta[name=description]').getAttribute('content'))!)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true)
  }
  expect(seen.size).toBe(ROUTES.length * 2)
})

test('every route is reached by links, and the new title gets the focus', async ({ page }) => {
  const mobile = test.info().project.name === 'mobile'
  const arrived = async (h1: RegExp) => {
    await expect(page.getByRole('heading', { level: 1 })).toContainText(h1)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  }
  const menu = async (name: string) => {
    if (mobile) await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('navigation', { name: mobile ? 'Menu' : 'Main' }).getByRole('link', { name, exact: true }).click()
  }
  await page.goto('/')
  await menu('How it works')
  await arrived(/The AI proposes/)
  await menu('Evaluation')
  await arrived(/40 of 40/)
  await menu('Clinic dashboard')
  await arrived(/^Dashboard$/)
  const nav = page.getByRole('navigation', { name: 'Clinic' })
  for (const name of ['Agenda', 'Patients', 'Settings']) {
    await nav.getByRole('link', { name }).click()
    await arrived(new RegExp(`^${name}$`))
  }
  await nav.getByRole('link', { name: /Call-backs/ }).click()
  await arrived(/^Call-backs$/)
  await page.goBack()
  await arrived(/^Settings$/)
  await page.goto('/')
  await page.getByRole('main').getByRole('link', { name: 'Try the live demo' }).first().click()
  await expect(page).toHaveURL(/\/demo$/)
  await expect(page.getByLabel('Your message')).toBeVisible()
})

test('an unknown address says so and leads back', async ({ page }) => {
  await page.goto('/nothing-here')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
  await page.getByRole('link', { name: 'Go to the home page' }).click()
  await expect(page).toHaveTitle(/books clinic appointments/)
})

test('the landing page loads no chat, clinic or Arabic code', async ({ page }) => {
  const files: string[] = []
  page.on('request', (r) => files.push(r.url()))
  await page.goto('/', { waitUntil: 'networkidle' })
  expect(files.filter((f) => /Demo-|clinic-|clinicStore|arabic|\/api\//i.test(f))).toEqual([])
})
