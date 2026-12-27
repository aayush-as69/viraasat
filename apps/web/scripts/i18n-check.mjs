// Lists translation keys used in the code that have no English string, and keys missing in hi / hi-Latn.
// Usage: node scripts/i18n-check.mjs [--area documents] [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const areaFilter = args.includes('--area') ? args[args.indexOf('--area') + 1] : null;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|jsx|mjs)$/.test(name) && !p.includes('/lib/i18n/')) out.push(p);
  }
  return out;
}

const used = new Map();
const re = /\bt\(\s*['"`]([a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)+)['"`]/g;
const re2 = /['"]((?:app|nav|lang|common|status|cat|fact|intake|claims|documents|visit|letters|ask|family|settings|review|pages|offline|privacy|help|home|evidence|tracker|assets|compare|reminders|sources|coverage|glossary|terms|errors|save)\.[a-zA-Z0-9_.-]+)['"]/g;
for (const dir of ['app', 'components', 'lib']) {
  for (const f of walk(join(root, dir))) {
    const src = readFileSync(f, 'utf8');
    for (const r of [re, re2]) for (const m of src.matchAll(r)) if (!m[1].endsWith('.')) used.set(m[1], f.replace(root + '/', ''));
  }
}

const { buildDictionaries } = await import(join(root, 'lib/i18n/dict-node.mjs'));
const dict = await buildDictionaries();
const report = { missing_en: [], missing_hi: [], missing_hiLatn: [] };
for (const [key, file] of [...used].sort()) {
  if (areaFilter && !key.startsWith(areaFilter + '.')) continue;
  if (dict.en[key] === undefined && Object.keys(dict.en).some((k) => k.startsWith(key + '.'))) continue; // a namespace prefix
  if (dict.en[key] === undefined) report.missing_en.push(`${key}  (${file})`);
  else {
    if (dict.hi[key] === undefined) report.missing_hi.push(key);
    if (dict['hi-Latn'][key] === undefined) report.missing_hiLatn.push(key);
  }
}
if (args.includes('--json')) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`used keys: ${used.size}`);
  for (const [k, v] of Object.entries(report)) console.log(`${k}: ${v.length}`);
  if (args.includes('--list')) for (const k of report.missing_en) console.log('  ' + k);
}
process.exitCode = report.missing_en.length || report.missing_hi.length || report.missing_hiLatn.length ? 1 : 0;
