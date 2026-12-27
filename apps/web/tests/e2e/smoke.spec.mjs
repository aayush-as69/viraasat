// Smoke: every route loads, has one h1, the shell (skip link, navigation, language), private caching,
// no uncaught errors and no sideways scrolling at 390px. Owner: J.
import { test, expect } from '@playwright/test';
import { routesToCheck } from './helpers/routes.mjs';
import { open, watchErrors, expectNoHorizontalScroll } from './helpers/app.mjs';

for (const { route, built, owner } of routesToCheck()) {
  test(`route ${route} loads (owner ${owner})`, async ({ page }) => {
    test.fixme(!built, `${route} is not built yet (owner ${owner})`);
    const errors = watchErrors(page);
    const res = await open(page, route);
    expect(res.status(), 'HTTP status').toBeLessThan(400);
    const cc = res.headers()['cache-control'] || '';
    expect(cc, 'private pages must not be cached by shared caches').toMatch(/no-store/);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).not.toBeEmpty();
    await expect(page.getByRole('link', { name: /skip to main content/i })).toHaveAttribute('href', '#main');
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeVisible();
    await expect(page.getByRole('combobox', { name: /language/i })).toBeVisible();
    expect(new URL(page.url()).search, 'no query string data in the URL').toBe('');
    await expectNoHorizontalScroll(page);
    // A Next.js error overlay or a raw i18n key on screen means the page is broken.
    // (In dev, <nextjs-portal> always hosts the dev indicator; only its error dialog counts.)
    await expect(page.locator('[data-nextjs-dialog], [data-nextjs-dialog-overlay]')).toHaveCount(0);
    const text = await page.locator('main').innerText();
    const rawKeys = text.match(/\b[a-z]+(?:[._-][a-z0-9]+)*\.[a-z0-9_]+\b/g)?.filter((k) => /^(nav|common|state|status|pages|intake|claims|documents|visit|letters|ask|family|settings|review|sample|disclaimer|category|fact|lang)\./.test(k)) || [];
    expect(rawKeys, 'untranslated i18n keys shown on screen').toEqual([]);
    expect(errors, 'uncaught errors').toEqual([]);
  });
}

test('the API health check answers through the web origin', async ({ request }) => {
  const r = await request.get('/v1/health');
  expect(r.ok()).toBeTruthy();
});

test('an unknown route shows a not-found page, not a crash', async ({ page }) => {
  const res = await page.goto('/this-route-does-not-exist', { waitUntil: 'domcontentloaded' });
  expect(res.status()).toBe(404);
});
