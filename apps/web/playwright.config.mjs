// Playwright configuration for Viraasat web (owner: J).
// Reuses an already running dev server at http://localhost:3000 (it proxies /v1/* to the API).
// On a normal machine, run `npx playwright install chromium` and unset PW_CHROMIUM_PATH to use Playwright's own binary.
import { defineConfig, devices } from '@playwright/test';

const BUNDLED = '/root/tools/chromium/chromium-bin';
const executablePath = process.env.PW_CHROMIUM_PATH ?? (process.env.PW_USE_PLAYWRIGHT_CHROMIUM ? undefined : BUNDLED);
const launchOptions = {
  executablePath: executablePath || undefined,
  args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'],
};

const phone = {
  ...devices['Desktop Chrome'],
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  hasTouch: true,
  launchOptions,
};

export default defineConfig({
  testDir: './tests/e2e',
  // Traces and failure screenshots are large, so they stay out of the repository by default.
  outputDir: process.env.PW_OUTPUT_DIR || 'test-results',
  // The dev server compiles routes on first request and is shared with other work, so allow time.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : 2,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: '../../docs/test-evidence/playwright-results.json' }],
    ['html', { outputFolder: process.env.PW_HTML_DIR || 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: process.env.VIRAASAT_WEB_URL || 'http://localhost:3000',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    navigationTimeout: 90_000,
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // No service worker caching between tests; each test gets a clean guest session.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'smoke', testMatch: /smoke\.spec\.mjs$/, use: phone },
    { name: 'e2e', testMatch: /journey-.*\.spec\.mjs$/, use: phone },
    { name: 'a11y', testMatch: /a11y.*\.spec\.mjs$/, use: phone },
    { name: 'visual', testMatch: /visual\.spec\.mjs$/, use: { ...phone, hasTouch: false } },
  ],
});
