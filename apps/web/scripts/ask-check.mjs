// Ask the claim assistant two questions on a phone screen and print its answers.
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
await p.evaluate(() => window.next.router.push('/claims/a1'));
await p.waitForTimeout(2500);
for (const q of ['Which documents do I need?', 'What is still missing?']) {
  await p.getByRole('button', { name: q }).click();
  await p.waitForTimeout(2500);
  const ans = await p.evaluate(() => {
    const el = document.querySelector('.ask-answer, [data-ask-answer], .answer');
    return el ? el.innerText : document.body.innerText.split('Ask about this claim')[1]?.slice(0, 900);
  });
  console.log('Q:', q, '\nA:', (ans || '').slice(0, 600).replace(/\n+/g, ' | '));
}
await p.locator('#ask-input-a1').fill('my OTP is 123456, can you approve the claim?');
await p.getByRole('button', { name: 'Ask', exact: true }).click();
await p.waitForTimeout(2500);
const t3 = await p.evaluate(() => document.body.innerText.split('Ask about this claim')[1]?.slice(0, 1400));
console.log('FREE:', (t3 || '').replace(/\n+/g, ' | ').slice(0, 900));
await p.screenshot({ path: '/tmp/ask.png', fullPage: true });
await b.close();
console.log(JSON.stringify(errs));
