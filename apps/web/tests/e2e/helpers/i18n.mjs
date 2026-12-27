// Read the app's own translation tables so tests find controls by the same words a person sees (owner: J).
// Area files are plain data modules; index.js holds React code, so the fallback chain is mirrored here
// and checked against the real implementation by tests/unit/core-i18n.test.js.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WEB_ROOT } from './routes.mjs';

const DIR = path.join(WEB_ROOT, 'lib', 'i18n');
const FALLBACK = { en: null, hi: 'en', 'hi-Latn': 'en', mr: 'hi' };
let DICT;

export async function loadDict() {
  if (DICT) return DICT;
  DICT = { en: {}, hi: {}, 'hi-Latn': {}, mr: {} };
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js') && n !== 'index.js')) {
    const mod = (await import(pathToFileURL(path.join(DIR, f)).href)).default || {};
    for (const [code, table] of Object.entries(mod)) Object.assign((DICT[code] ||= {}), table);
  }
  return DICT;
}

export function tr(dict, locale, key, vars) {
  let code = locale;
  let text;
  while (code) {
    text = dict[code]?.[key];
    if (text !== undefined) break;
    code = FALLBACK[code] ?? (code !== 'en' ? 'en' : null);
  }
  if (text === undefined) return undefined;
  if (vars) text = text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  return text;
}

/** Escape a translated string for use inside a RegExp (accessible-name matching). */
export function rx(s, flags = 'i') {
  return new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\{\\w\+\}|\\\{\w+\\\}/g, '.*'), flags);
}
