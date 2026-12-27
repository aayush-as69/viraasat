import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/root/tools/chromium/chromium-bin', args: ['--no-sandbox','--no-zygote','--disable-gpu','--use-gl=disabled','--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('http://localhost:3000/intake/describe', { waitUntil: 'networkidle' });
for (let i = 0; i < 20; i++) { await p.keyboard.press('Tab'); console.log(i, await p.evaluate(() => { const e = document.activeElement; return e.tagName + ' ' + (e.innerText || e.getAttribute('aria-label') || e.id || '').slice(0, 40); })); }
await b.close();
