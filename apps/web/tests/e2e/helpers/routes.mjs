// Route inventory for smoke, a11y and visual checks (owner: J).
// Routes are discovered from apps/web/app/**/page.js so new pages are covered automatically.
// EXPECTED lists the screens the spec requires; a missing one is reported as fixme, never as a pass.
import { readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const REPO_ROOT = path.resolve(WEB_ROOT, '..', '..');
const APP_DIR = path.join(WEB_ROOT, 'app');

/** Owner agent by first path segment (E intake, F home/claims/assets/compare, G documents/vault/visit,
 * H letters/ask/reminders, I family/settings/info/review console). */
const OWNER = {
  '': 'lead', start: 'E', intake: 'E', describe: 'E', guided: 'E', voice: 'E', review: 'E', sample: 'E', resume: 'E', edit: 'E',
  home: 'F', claims: 'F', claim: 'F', assets: 'F', asset: 'F', compare: 'F', 'what-if': 'F', inventory: 'F', leads: 'F', today: 'F',
  documents: 'G', vault: 'G', visit: 'G', gathering: 'G', print: 'G',
  letters: 'H', letter: 'H', ask: 'H', reminders: 'H', assistant: 'H',
  family: 'I', join: 'I', settings: 'I', privacy: 'I', terms: 'I', coverage: 'I', sources: 'I', help: 'I', glossary: 'I',
  account: 'I', save: 'I', 'review-console': 'I', reviewer: 'I', about: 'I', correction: 'I', corrections: 'I', data: 'I',
};

export function ownerOf(route) {
  const seg = route.split('/').filter(Boolean)[0] || '';
  return OWNER[seg] || '?';
}

/** Screens the spec names. Paths follow the agreed layout; if an agent picks another path the
 * discovered list still covers it and this entry is reported as missing so the mismatch is visible. */
export const EXPECTED = [
  '/', '/start', '/review', '/sample', '/home', '/claims', '/compare',
  '/documents', '/visit', '/letters', '/ask', '/reminders',
  '/family', '/join', '/settings', '/privacy', '/terms', '/coverage', '/sources', '/help', '/glossary', '/review-console',
];

function walk(dir, segs, out) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name.startsWith('_') || name === 'api') continue;
    walk(full, [...segs, name], out);
  }
  if (existsSync(path.join(dir, 'page.js')) || existsSync(path.join(dir, 'page.jsx'))) {
    const visible = segs.filter((s) => !(s.startsWith('(') && s.endsWith(')')));
    out.push({ route: '/' + visible.join('/'), dynamic: visible.some((s) => s.startsWith('[')) });
  }
}

export function discoverRoutes() {
  const out = [];
  walk(APP_DIR, [], out);
  return out.sort((a, b) => a.route.localeCompare(b.route));
}

/** Static routes to visit: discovered static pages plus expected ones not yet built (they become fixme). */
export function routesToCheck() {
  const found = discoverRoutes();
  const staticFound = found.filter((r) => !r.dynamic).map((r) => r.route);
  const all = [...new Set([...staticFound, ...EXPECTED])].sort();
  return all.map((route) => ({ route, built: staticFound.includes(route), owner: ownerOf(route) }));
}

export function dynamicRoutes() {
  return discoverRoutes().filter((r) => r.dynamic).map((r) => r.route);
}

/** File-system safe name for a route, used in screenshot file names. */
export function slug(route) {
  return route === '/' ? 'entry' : route.replace(/^\//, '').replace(/[^\w-]+/g, '_');
}
