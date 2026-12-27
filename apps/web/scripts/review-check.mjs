// Sign in as the local demo reviewer and look at the reviewer console at phone and desktop width.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const pw = readFileSync('/tmp/demo-pw', 'utf8').trim();
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
for (const w of [390, 1440]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
  await p.goto('http://localhost:3000/account', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').first().fill(process.env.WHO || 'demo.reviewer@viraasat.invalid');
  await p.locator('input[type=password]').first().fill(pw);
  await p.locator('input[type=password]').first().press('Enter');
  await p.waitForTimeout(2500);
  await p.evaluate(() => window.next.router.push('/review-console'));
  await p.waitForTimeout(4000);
  await p.screenshot({ path: `/tmp/rc-${w}.png`, fullPage: true });
  const txt = await p.evaluate(() => document.body.innerText);
  console.log(w, txt.slice(0, 600).replace(/\n+/g, ' | '));
  console.log(JSON.stringify(errs));
  await p.close();
}
await b.close();
