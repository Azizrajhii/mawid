import { test, type Page } from '@playwright/test'

/** Each test is another visitor. On the local test server only: a deployed site keeps its real per-IP message limit. */
export async function asNewVisitor(page: Page) {
  if (!process.env.BASE_URL) await page.setExtraHTTPHeaders({ 'x-forwarded-for': `${test.info().testId}-${Date.now()}` })
}
