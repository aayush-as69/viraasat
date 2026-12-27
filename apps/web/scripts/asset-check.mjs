// Correct a fact and add a new category item in a phone browser, then report errors.
import { chromium } from '@playwright/test';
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
await p.evaluate(() => window.next.router.push('/assets/a2/edit'));
await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/a-1.png', fullPage: true });
const nom = p.locator('fieldset', { hasText: 'Nominee' }).first();
await nom.getByRole('button', { name: 'No nominee registered' }).click();
await p.getByRole('button', { name: 'Save and update my plan' }).click();
await p.waitForURL('**/claims/a2', { timeout: 30000 });
await p.waitForTimeout(2500);
let txt = await p.evaluate(() => document.body.innerText);
console.log('A2 after edit:', (txt.match(/NEXT STEP\n[^\n]+/i) || [''])[0].replace('\n', ' | '));
await p.evaluate(() => window.next.router.push('/assets/new?category=life_insurance'));
await p.waitForTimeout(3000);
await p.fill('input[list=inst-list]', 'Sample Life Insurer');
await p.screenshot({ path: '/tmp/a-2.png', fullPage: true });
await p.getByRole('button', { name: 'Save and update my plan' }).click();
await p.waitForURL('**/claims/a*', { timeout: 30000 });
await p.waitForTimeout(2500);
txt = await p.evaluate(() => document.body.innerText);
console.log('New item:', p.url(), (txt.match(/NEXT STEP\n[^\n]+/i) || [''])[0].replace('\n', ' | '));
await p.screenshot({ path: '/tmp/a-3.png', fullPage: true });
await b.close();
console.log(JSON.stringify(errs, null, 1));
