// Answer the guided questions for a small case in a phone browser and report errors.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
const click = async (name) => {
  await p.getByRole('button', { name, exact: false }).first().click();
  await p.waitForTimeout(500);
};
const h1 = async () => (await p.locator('h1').first().innerText()).trim();
await p.goto('http://localhost:3000/start', { waitUntil: 'networkidle' });
await p.getByLabel(/Sample banks/).check();
await p.getByRole('link', { name: /Answer questions/ }).click();
await p.waitForURL('**/intake/guided**');
await p.waitForTimeout(800);
const seen = [];
const plan = { 'Who passed away?': 'Your father', 'What did they have?': 'Savings account', 'Which bank or office?': 'Kaveri', 'Was it in one name': 'In one name only', 'Was a nominee registered?': 'Yes', 'Who is the nominee?': 'Your mother', 'Who will make this claim?': 'Your mother', 'In what role': 'nominee', 'Is anyone involved under 18?': 'No', 'Is this everything': 'That is all for now', 'Did they leave a will?': 'No', 'Does the family have': 'None of these', 'Is anyone disputing': 'No', 'Has a court ordered': 'No' };
for (let i = 0; i < 25; i++) {
  const q = await h1();
  seen.push(q);
  if (q.startsWith('Ready to make')) break;
  const key = Object.keys(plan).find((k) => q.startsWith(k));
  if (!key) {
    console.log('UNPLANNED', q);
    break;
  }
  if (key === 'Who is the nominee?') {
    await p.selectOption('#add-rel', 'mother');
    await click('Add');
    await click('Continue');
    continue;
  }
  await click(plan[key]);
}
await p.screenshot({ path: '/tmp/g-finish.png', fullPage: true });
await click('Make my plan');
await p.waitForURL('**/home', { timeout: 60000 }).catch(() => {});
await p.waitForTimeout(3000);
await p.screenshot({ path: '/tmp/g-home.png', fullPage: true });
const txt = await p.evaluate(() => document.body.innerText);
console.log(seen.join(' | '));
console.log(p.url(), (txt.match(/Kaveri[^\n]*\n[^\n]*/) || [''])[0]);
await b.close();
console.log(JSON.stringify(errs, null, 1));
