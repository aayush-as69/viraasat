// Usage: node scripts-screenshot.mjs <url> <width> <out.png> [fullPage=1]
// Uses CHROMIUM_PATH (default /root/tools/chromium/chromium-bin).
import { chromium } from '@playwright/test';
const [url, width = '390', out = '/tmp/shot.png', full = '1'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/root/tools/chromium/chromium-bin',
  args: ['--no-sandbox', '--no-zygote', '--disable-gpu', '--use-gl=disabled', '--disable-software-rasterizer'] });
const p = await b.newPage({ viewport: { width: Number(width), height: 800 } });
await p.goto(url, { waitUntil: 'networkidle' });
await p.screenshot({ path: out, fullPage: full === '1' });
await b.close();
console.log(out);
