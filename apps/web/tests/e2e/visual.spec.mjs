// Visual evidence (owner: J): every built route at 320, 390, 768 and 1440 CSS px in English, and at
// 320 and 390 in Hindi (long Devanagari strings), saved to docs/test-evidence/screenshots/.
// These are inspected by a person (or the QA agent with an image viewer); the test itself only fails on
// sideways scrolling or text that overflows its control, which are objective defects.
import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { routesToCheck, REPO_ROOT, slug } from './helpers/routes.mjs';
import { open, hideDevOverlay } from './helpers/app.mjs';

const OUT = path.join(REPO_ROOT, 'docs/test-evidence/screenshots');
const WIDTHS = [320, 390, 768, 1440];
const PLAN = [
  ...WIDTHS.map((w) => ({ w, locale: 'en' })),
  { w: 320, locale: 'hi' },
  { w: 390, locale: 'hi' },
  { w: 390, locale: 'hi-Latn' },
];

for (const { route, built, owner } of routesToCheck()) {
  for (const { w, locale } of PLAN) {
    test(`screens ${route} ${locale} @${w} (owner ${owner})`, async ({ page }) => {
      test.fixme(!built, `${route} is not built yet (owner ${owner})`);
      mkdirSync(OUT, { recursive: true });
      await page.addInitScript((c) => window.localStorage.setItem('viraasat.locale', c), locale);
      await page.setViewportSize({ width: w, height: w >= 768 ? 900 : 800 });
      await open(page, route);
      await hideDevOverlay(page);
      await page.evaluate(() => document.fonts?.ready);
      const file = path.join(OUT, `${slug(route)}-${locale === 'en' ? '' : locale + '-'}${w}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `sideways scroll at ${w}px`).toBeLessThanOrEqual(1);
      const overflowing = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('main button, main .btn, main .choice, main .badge, nav a, main select, main label')) {
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') out.push((el.innerText || '').trim().slice(0, 40));
          if (r.right > window.innerWidth + 1) out.push(`off-screen: ${(el.innerText || '').trim().slice(0, 40)}`);
        }
        return out;
      });
      expect(overflowing, 'controls whose text overflows or leaves the screen').toEqual([]);
    });
  }
}
