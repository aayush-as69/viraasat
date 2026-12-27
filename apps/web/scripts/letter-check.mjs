// Read the sample letter end to end in a browser and report errors. Usage: node scripts/letter-check.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const fx = JSON.parse(readFileSync(new URL('../../../fixtures/letters/neelgiri-two-requests.json', import.meta.url)));
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
await p.goto('http://localhost:3000/sample', { waitUntil: 'networkidle' });
await p.waitForURL('**/review');
for (let i = 0; i < 20; i++) {
  const btn = p.locator('.prop:not(.decided) .prop-actions .btn.primary').first();
  if (!(await btn.count())) break;
  await btn.click();
}
await p.locator('.confirm-bar .btn.primary').click();
await p.waitForURL('**/home');
await p.waitForTimeout(1500);
await p.evaluate(() => window.next.router.push('/letters'));
await p.waitForTimeout(2500);
await p.fill('#letter-text', fx.text);
await p.getByRole('button', { name: /^Next/ }).click();
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/l-1.png', fullPage: true });
await p.getByRole('button', { name: /Read the letter/ }).click();
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/l-2.png', fullPage: true });
for (const cb of await p.locator('input[type=checkbox]:not(:disabled)').all()) await cb.check().catch(() => {});
await p.fill('#lc-issuer', fx.issuer).catch(() => {});
for (const cb of await p.locator('input[type=checkbox]:not(:disabled)').all()) await cb.check().catch(() => {});
await p.screenshot({ path: '/tmp/l-3.png', fullPage: true });
await p.getByRole('button', { name: /^Continue/ }).click();
await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/l-4.png', fullPage: true });
const txt = await p.evaluate(() => document.body.innerText);
console.log(txt.includes('Be careful with this letter') ? 'FLAG SHOWN' : 'NO FLAG', txt.match(/What the letter asks for \(\d+\)/)?.[0]);
await b.close();
console.log(JSON.stringify(errs, null, 1));
