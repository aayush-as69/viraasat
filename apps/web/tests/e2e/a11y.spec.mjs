// Accessibility checks (owner: J): axe WCAG 2.x A/AA on every route in English and Hindi, keyboard
// access, visible focus, skip link, predictable Back, 200% text at 390px, 320px reflow, reduced motion
// and touch target size. Automated checks are not a certification; manual and expert review remain.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { routesToCheck, REPO_ROOT, slug } from './helpers/routes.mjs';
import { open, hideDevOverlay, expectNoHorizontalScroll } from './helpers/app.mjs';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const OUT = path.join(REPO_ROOT, 'docs/test-evidence/axe');
const ROUTES = routesToCheck();

function summarise(violations) {
  return violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
    count: v.nodes.length,
  }));
}

async function axe(page) {
  return new AxeBuilder({ page }).withTags(TAGS).exclude('nextjs-portal').analyze();
}

async function setLocale(page, code) {
  await page.addInitScript((c) => {
    try {
      window.localStorage.setItem('viraasat.locale', c);
    } catch {
      /* ignore */
    }
  }, code);
}

test.describe('axe WCAG 2.x A/AA', () => {
  for (const { route, built, owner } of ROUTES) {
    for (const locale of ['en', 'hi']) {
      test(`axe ${route} [${locale}] (owner ${owner})`, async ({ page }) => {
        test.fixme(!built, `${route} is not built yet (owner ${owner})`);
        await setLocale(page, locale);
        await open(page, route);
        await hideDevOverlay(page);
        if (locale === 'hi') await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
        const result = await axe(page);
        const v = summarise(result.violations);
        mkdirSync(OUT, { recursive: true });
        writeFileSync(path.join(OUT, `${slug(route)}-${locale}.json`), JSON.stringify({ route, locale, violations: v, passes: result.passes.length }, null, 1));
        expect(v, `axe violations on ${route} (${locale})`).toEqual([]);
      });
    }
  }
});

test.describe('keyboard', () => {
  test('first Tab reaches the skip link, which moves focus to main content', async ({ page }) => {
    await open(page, '/');
    await page.keyboard.press('Tab');
    const first = page.locator(':focus');
    await expect(first).toHaveText(/skip to main content/i);
    await expect(first).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  for (const { route, built, owner } of ROUTES) {
    test(`Tab order reaches the main action with a visible focus ring: ${route} (owner ${owner})`, async ({ page }) => {
      test.fixme(!built, `${route} is not built yet (owner ${owner})`);
      await open(page, route);
      await hideDevOverlay(page);
      // The page's primary action: a .primary button/link inside main, else the first control in main.
      const target = await page.evaluate(() => {
        const main = document.querySelector('main');
        // Disabled controls are not in the Tab order, and a radio group takes focus on its checked radio.
        // Controls inside a closed <details> are not reachable until it opens, so only visible ones count.
        const first = (sel) => [...main.querySelectorAll(sel)].find((e) => e.checkVisibility?.() ?? e.offsetParent !== null);
        const el =
          first('.btn.primary:not([disabled]), button.primary:not([disabled]), a.primary') ||
          first('a[href], button:not([disabled]), summary, input:not([type=radio]):not([disabled]), input[type=radio]:checked, select, textarea, [tabindex="0"]') ||
          first('input[type=radio]');
        if (!el) return null;
        el.setAttribute('data-j-target', '1');
        return el.outerHTML.slice(0, 120);
      });
      test.skip(!target, 'page has no interactive control in main');
      let reached = false;
      const unfocusedStyle = await page.locator('[data-j-target]').evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.outlineStyle}|${s.outlineWidth}|${s.boxShadow}`;
      });
      for (let i = 0; i < 60 && !reached; i += 1) {
        await page.keyboard.press('Tab');
        reached = await page.evaluate(() => document.activeElement?.hasAttribute('data-j-target'));
      }
      expect(reached, `Tab never reached ${target}`).toBe(true);
      const focused = page.locator('[data-j-target]');
      await expect(focused).toBeVisible();
      const ring = await focused.evaluate((el) => {
        const s = getComputedStyle(el);
        return { outline: `${s.outlineStyle}|${s.outlineWidth}|${s.boxShadow}`, w: parseFloat(s.outlineWidth), style: s.outlineStyle, shadow: s.boxShadow };
      });
      const visible = (ring.style !== 'none' && ring.w >= 2) || (ring.shadow && ring.shadow !== 'none');
      expect(visible, `focus indicator on ${target}: ${ring.outline}`).toBe(true);
      expect(ring.outline, 'focused style differs from unfocused').not.toBe(unfocusedStyle);
    });
  }

  test('browser Back returns to the previous screen with its heading', async ({ page }) => {
    await open(page, '/');
    const h1 = await page.locator('h1').innerText();
    const link = page.locator('main a[href^="/"]').first();
    const href = await link.getAttribute('href');
    await link.click();
    await page.waitForURL((u) => u.pathname === href);
    await page.goBack();
    await page.waitForURL((u) => u.pathname === '/');
    await expect(page.locator('h1')).toHaveText(h1);
    await page.goForward();
    await page.waitForURL((u) => u.pathname === href);
  });
});

test.describe('zoom, reflow, motion and targets', () => {
  for (const { route, built, owner } of ROUTES) {
    test(`200% text at 390px and 320px reflow without sideways scroll: ${route} (owner ${owner})`, async ({ page }) => {
      test.fixme(!built, `${route} is not built yet (owner ${owner})`);
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, route);
      await hideDevOverlay(page);
      await page.addStyleTag({ content: 'html{font-size:200% !important}' });
      await page.waitForTimeout(100);
      await expectNoHorizontalScroll(page);
      await page.addStyleTag({ content: 'html{font-size:100% !important}' });
      await page.setViewportSize({ width: 320, height: 720 });
      await page.waitForTimeout(100);
      await expectNoHorizontalScroll(page);
    });

    test(`primary controls are at least 44×44 px: ${route} (owner ${owner})`, async ({ page }) => {
      test.fixme(!built, `${route} is not built yet (owner ${owner})`);
      await open(page, route);
      await hideDevOverlay(page);
      const small = await page.evaluate(() => {
        const sel = 'button, .btn, .choice, [role="button"], select, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, nav a, a.btn';
        const out = [];
        for (const el of document.querySelectorAll(sel)) {
          if (el.closest('nextjs-portal')) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue; // hidden
          const s = getComputedStyle(el);
          if (s.visibility === 'hidden' || s.display === 'none') continue;
          if (el.closest('.sr-only')) continue;
          if (r.height < 44 || r.width < 44) {
            out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().replace(/\s+/g, '.') : ''} "${(el.innerText || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 40)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
          }
        }
        // Checkboxes and radios count by their label, which is the real tap target.
        for (const el of document.querySelectorAll('input[type="checkbox"], input[type="radio"]')) {
          const box = (el.closest('label') || el).getBoundingClientRect();
          if (box.width && box.height < 44) out.push(`${el.type} label "${(el.closest('label')?.innerText || '').trim().slice(0, 40)}" ${Math.round(box.width)}×${Math.round(box.height)}`);
        }
        return out;
      });
      expect(small, 'controls smaller than 44 px').toEqual([]);
    });
  }

  test('reduced motion: no animation or long transition runs', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const moving = [];
    for (const { route, built } of ROUTES.filter((r) => r.built)) {
      await open(page, route);
      const found = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('nextjs-portal')) continue;
          const s = getComputedStyle(el);
          const anim = s.animationName !== 'none' && s.animationDuration.split(',').some((d) => parseFloat(d) > 0.01);
          const trans = s.transitionDuration.split(',').some((d) => parseFloat(d) > 0.01) && s.transitionProperty !== 'none';
          if (anim || trans) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} ${anim ? 'animation ' + s.animationName : 'transition ' + s.transitionProperty + ' ' + s.transitionDuration}`);
        }
        return out.slice(0, 10);
      });
      for (const f of found) moving.push(`${route}: ${f}`);
      void built;
    }
    expect(moving, 'motion still running with prefers-reduced-motion').toEqual([]);
  });

  test('Hindi long strings fit at 320px on the entry page', async ({ page }) => {
    await setLocale(page, 'hi');
    await page.setViewportSize({ width: 320, height: 720 });
    await open(page, '/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expectNoHorizontalScroll(page);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('main *')]
        .filter((el) => el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
        .map((el) => el.textContent.trim().slice(0, 40)),
    );
    expect(clipped, 'text clipped inside its box').toEqual([]);
  });
});
