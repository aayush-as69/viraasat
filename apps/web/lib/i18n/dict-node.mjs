// Node-side loader for the string tables (no React), used by scripts and unit tests.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export async function buildDictionaries() {
  const dict = { en: {}, hi: {}, 'hi-Latn': {}, mr: {} };
  for (const f of readdirSync(here)) {
    if (!f.endsWith('.js') || f === 'index.js') continue;
    const mod = await import(pathToFileURL(join(here, f)).href);
    for (const [code, table] of Object.entries(mod.default || {})) Object.assign((dict[code] ||= {}), table);
  }
  return dict;
}
