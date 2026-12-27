// Guest API client for tests (owner: J). Talks to the same origin as the browser (/v1/* via the web proxy),
// so it exercises the exact path the app uses. Only synthetic fixtures are ever sent.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import { REPO_ROOT } from './routes.mjs';

export const OPENING = JSON.parse(readFileSync(path.join(REPO_ROOT, 'fixtures/cases/opening-case.json'), 'utf8'));
export const LETTER = JSON.parse(readFileSync(path.join(REPO_ROOT, 'fixtures/letters/neelgiri-two-requests.json'), 'utf8'));
export const SAMPLE_RELEASE = 'sample-banks-2026.1';
export const NAMED_RELEASE = 'in-banks-2026.0-draft';

/** Create a guest API session bound to a Playwright APIRequestContext (keeps the guest cookie). */
export async function guest(request) {
  const s = await request.get('/v1/session');
  if (!s.ok()) throw new Error(`session failed ${s.status()}`);
  const { csrf_token: csrf } = await s.json();
  const headers = { 'x-csrf-token': csrf };
  const post = async (p, body) => {
    const r = await request.post(p, { data: body, headers });
    return r;
  };
  const json = async (p, body) => {
    const r = await post(p, body);
    if (!r.ok()) throw new Error(`${p} → ${r.status()} ${await r.text()}`);
    return r.json();
  };
  return {
    csrf,
    post,
    json,
    async confirmText(text, edits = []) {
      const { extraction } = await json('/v1/intake/extract', { text });
      const decisions = Object.fromEntries(extraction.proposals.map((p) => [p.id, { action: 'accept' }]));
      const { facts } = await json('/v1/intake/confirm', { text, extraction, decisions, asset_edits: edits });
      return facts;
    },
    evaluate: (facts, release_id = SAMPLE_RELEASE) => json('/v1/plans/evaluate', { facts, release_id }),
    async visitSheet(body) {
      const r = await post('/v1/print/visit-sheet', body);
      return { status: r.status(), headers: r.headers(), body: await r.body() };
    },
  };
}

/** Extract text from a PDF buffer with poppler's pdftotext (installed on the build machine). */
export function pdfText(buf) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'vpdf-'));
  const f = path.join(dir, 'in.pdf');
  writeFileSync(f, buf);
  return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' });
}
