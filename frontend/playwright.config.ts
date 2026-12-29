import { defineConfig, devices } from '@playwright/test'

// Runs against the built app served by FastAPI, with the offline rules instead of Gemini.
// BASE_URL=https://… npx playwright test  → run against a deployed site instead.
const external = process.env.BASE_URL
const python = process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : '.venv/bin/python'

export default defineConfig({
  workers: 1, // in parallel, two tests can want the same slot: that race is tested in the backend
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: { baseURL: external ?? 'http://127.0.0.1:8079', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: external ? undefined : {
    command: `${python} -m uvicorn app.main:app --port 8079`,
    cwd: '../backend',
    url: 'http://127.0.0.1:8079/api/health',
    env: { LLM_PROVIDER: 'fake', DATABASE_URL: 'sqlite:///e2e.sqlite', DEMO_MODE: '1' },
  },
})
