// Walk the sample journey in a browser, report console errors and untranslated keys, and take screenshots.
// Usage: W=390 LOCALE=hi OUT=/tmp/j node scripts/journey-check.mjs
import { chromium } from '@playwright/test';
const W = Number(process.env.W || 390);
const out = process.env.OUT || '/tmp/j';
const locale = process.env.LOCALE || 'en';
const base = process.env.BASE || 'http://localhost:3000';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const ctx = await b.newContext({ viewport: { width: W, height: 844 } });
await ctx.addInitScript((l) => window.localStorage.setItem('viraasat.locale', l), locale);
const p = await ctx.newPage();
const errs = [];
const keys = new Set();
p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
const scan = async (name) => {
  const text = await p.evaluate(() => document.body.innerText);
  for (const m of text.matchAll(/\b(?:[a-z]+(?:-[A-Z][a-z]+)?\.){2,}[a-z_]+\b/g)) if (!/^(www|rbi|udgam)\./.test(m[0])) keys.add(`${name}: ${m[0]}`);
  await p.screenshot({ path: `${out}-${name}.png`, fullPage: true });
};
const nav = async (href) => {
  await p.evaluate((h) => {
    const a = [...document.querySelectorAll(`a[href="${h}"]`)][0];
    if (a) a.click();
    else window.history.pushState({}, '', h);
  }, href);
  await p.waitForTimeout(1500);
};
await p.goto(base + '/', { waitUntil: 'networkidle' });
await scan('0-entry');
await p.goto(base + '/sample', { waitUntil: 'networkidle' });
await p.waitForURL('**/review', { timeout: 60000 });
await p.waitForTimeout(800);
await scan('1-review');
for (let i = 0; i < 20; i++) {
  const btn = p.locator('.prop:not(.decided) .prop-actions .btn.primary').first();
  if (!(await btn.count())) break;
  await btn.click();
}
await p.locator('.confirm-bar .btn.primary').click();
await p.waitForURL('**/home', { timeout: 60000 });
await p.waitForTimeout(2500);
await scan('2-home');
for (const [href, name] of [['/claims', '3-claims'], ['/documents', '4-documents'], ['/visit', '5-visit'], ['/settings', '6-settings'], ['/family', '7-family'], ['/documents/vault', '8-vault']]) {
  await p.evaluate((h) => window.next?.router?.push(h), href);
  await p.waitForTimeout(2500);
  await scan(name);
}
// open first claim
await p.evaluate(() => window.next?.router?.push('/claims/a1'));
await p.waitForTimeout(2500);
await scan('9-claim-a1');
await b.close();
console.log('ERRORS', JSON.stringify(errs, null, 1));
console.log('KEYS', JSON.stringify([...keys], null, 1));
