// Shared Playwright helpers (owner: J).
import { expect } from '@playwright/test';
import { loadDict, tr, rx } from './i18n.mjs';

export { rx };

/** Does the route render (not a 404)? Uses the page's own response so the dev server compiles it once. */
export async function routeExists(request, route) {
  const r = await request.get(route, { maxRedirects: 0, timeout: 120_000 }).catch(() => null);
  if (!r) return false;
  return r.status() !== 404;
}

/** Mark the current test fixme (not passed) when a page the journey needs is not built yet. */
export async function needRoutes(test, request, routes, owner) {
  const missing = [];
  for (const r of routes) if (!(await routeExists(request, r))) missing.push(r);
  test.fixme(missing.length > 0, `page not built yet: ${missing.join(', ')} (owner ${owner})`);
}

/** Navigate and wait until the client app has hydrated (main landmark present, no Next error overlay). */
export async function open(page, route) {
  const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
  await page.locator('main#main').waitFor({ state: 'attached' });
  await page.waitForLoadState('load');
  // Give React a moment to hydrate client components; wait for any loading status to settle.
  await page.waitForFunction(() => document.readyState === 'complete');
  await page.waitForTimeout(150);
  return res;
}

/** Hide the Next.js dev-only indicator so screenshots and axe see only the app. */
export async function hideDevOverlay(page) {
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
}

/** A translator bound to a locale: t('nav.home') → visible text. Throws on unknown keys so tests fail loudly. */
export async function translator(locale = 'en') {
  const dict = await loadDict();
  const t = (key, vars) => {
    const v = tr(dict, locale, key, vars);
    if (v === undefined) throw new Error(`missing i18n key ${key}`);
    return v;
  };
  t.maybe = (key, vars) => tr(dict, locale, key, vars);
  t.dict = dict;
  /** First key (of several candidates) that exists — lets a test follow whichever key an agent chose. */
  t.any = (...keys) => {
    for (const k of keys) {
      const v = tr(dict, locale, k);
      if (v !== undefined) return v;
    }
    throw new Error(`none of these i18n keys exist: ${keys.join(', ')}`);
  };
  /** Find keys by prefix and English text pattern, for discovery when key names are not fixed yet. */
  t.find = (prefix, re) => Object.entries(dict.en).filter(([k, v]) => k.startsWith(prefix) && re.test(v)).map(([k]) => k);
  return t;
}

/** Choose the UI language through the visible language switcher. */
export async function setLanguage(page, label) {
  const sel = page.getByRole('combobox', { name: /language|भाषा|bhasha/i }).first();
  await sel.selectOption({ label });
}

/** Record every request the page makes, with JSON bodies decoded, for privacy assertions. */
export function recordRequests(page) {
  const log = [];
  page.on('request', (req) => {
    let body = null;
    try {
      body = req.postDataJSON();
    } catch {
      body = req.postData();
    }
    log.push({ url: req.url(), method: req.method(), body });
  });
  return log;
}

export async function expectNoHorizontalScroll(page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'page must not scroll sideways').toBeLessThanOrEqual(1);
}

/** Collect uncaught page errors and console errors (React hydration errors show up here). */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    // Network failures we cause on purpose (offline tests) and dev-only HMR noise are not app errors.
    if (/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|webpack-hmr|\[HMR\]|Download the React DevTools/i.test(text)) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}
