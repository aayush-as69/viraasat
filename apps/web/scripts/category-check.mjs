// Add a sample item in three new categories on a phone screen and report the plan each gets.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: Number(process.env.W || 390), height: 844 } });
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

async function add(cat, inst, fill, shot) {
  await p.evaluate((c) => window.next.router.push('/assets/new?category=' + c), cat);
  await p.waitForTimeout(2500);
  await p.getByRole('radio', { name: inst }).check();
  await fill();
  await p.screenshot({ path: `/tmp/cat-${shot}-form.png`, fullPage: true });
  await p.getByRole('button', { name: 'Save and update my plan' }).click();
  await p.waitForURL('**/claims/a*', { timeout: 30000 });
  await p.waitForTimeout(2500);
  const txt = await p.evaluate(() => document.body.innerText);
  console.log(cat, '->', (txt.match(/Next step\s*\n+([^\n]+)/i) || [, '(no next step)'])[1], '||', (txt.match(/What fits\s*\n([\s\S]{0,200}?)\n\s*(See the source|What is)/i) || [, ''])[1].replace(/\n+/g, ' ; '));
  await p.screenshot({ path: `/tmp/cat-${shot}-claim.png`, fullPage: true });
}
const detail = (label, value) => p.locator('label', { hasText: label }).locator('select').selectOption(value);
const nominee = async () => {
  const fs = p.locator('fieldset', { hasText: 'Nominee' }).first();
  await fs.getByRole('button', { name: 'Yes' }).click().catch(async () => fs.locator('.seg button').nth(0).click());
  await fs.getByRole('checkbox').first().check();
};
await add('life_insurance', 'Suraksha Jeevan Bima (fictional)', async () => {
  await nominee();
  await detail('Policy status', 'in_force');
  await detail('How long the policy had run', '3_years_or_more');
  await detail('Policy assigned', 'false');
}, 'life');
await add('government_benefit', 'Sample District Welfare Office (fictional)', async () => {
  await p.locator('label', { hasText: /^Type/ }).locator('select').first().selectOption('state_family_benefit');
  await p.locator('fieldset', { hasText: 'Do you know it exists' }).first().locator('button').first().click().catch(() => {});
  await detail("main earner", 'true');
  await detail('Household ration', 'priority_household');
}, 'benefit');
await add('post_office', 'Sample Dak Savings (fictional)', async () => {
  await p.locator('label', { hasText: /^Type/ }).locator('select').first().selectOption('nsc');
  await p.locator('fieldset', { hasText: 'Holding' }).first().getByRole('button', { name: /one name|sole/i }).first().click();
  await nominee();
}, 'post');
await b.close();
console.log(JSON.stringify(errs, null, 1));
