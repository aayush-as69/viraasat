// Walk the sample journey in a phone-sized browser, report console errors and take screenshots.
import { chromium } from '@playwright/test';
const W = Number(process.env.W || 390);
const out = process.env.OUT || '/tmp/j';
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: W, height: 844 } });
const errs = [];
p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
const shot = async (n) => p.screenshot({ path: `${out}-${n}.png`, fullPage: true });
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await shot('0-entry');
await p.goto('http://localhost:3000/sample', { waitUntil: 'networkidle' });
await p.waitForURL('**/review', { timeout: 60000 });
await p.waitForLoadState('networkidle');
await shot('1-review');
// accept every proposal
for (let i = 0; i < 20; i++) {
  const btn = p.locator('.prop:not(.decided) .prop-actions .btn.primary').first();
  if (!(await btn.count())) break;
  await btn.click();
}
await shot('2-review-done');
await p.locator('.confirm-bar .btn.primary').click();
await p.waitForURL('**/home', { timeout: 60000 });
await p.waitForTimeout(2500);
await shot('3-home');
await p.goto('http://localhost:3000/claims', { waitUntil: 'networkidle' }).catch(() => {});
console.log('claims url after goto', p.url());
await shot('4-claims');
await b.close();
console.log(JSON.stringify(errs, null, 1));
