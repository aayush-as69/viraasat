// Print evidence (owner: J): visit sheets fetched through the web origin for the sample and named-bank
// opening case, in English and Hindi. Checks the HTTP contract, watermark, redaction, single-institution
// scope and dates, and renders each page to PNG (pdftoppm -r 70) under docs/test-evidence/pdf/ so a person
// can look at the layout and the Devanagari shaping, which text extraction cannot judge.
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { REPO_ROOT } from './helpers/routes.mjs';
import { guest, OPENING, pdfText, NAMED_RELEASE } from './helpers/api.mjs';

const OUT = path.join(REPO_ROOT, 'docs/test-evidence/pdf');
const INDIA_TODAY = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
async function serverToday(request) {
  return (await (await request.get('/v1/time')).json()).today;
}

function render(name, buf) {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.png'))) rmSync(path.join(OUT, f));
  const pdf = path.join(OUT, `${name}.pdf`);
  writeFileSync(pdf, buf);
  execFileSync('pdftoppm', ['-r', '70', '-png', pdf, path.join(OUT, name)]);
  return readdirSync(OUT).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.png'));
}

// Identifying details that a redacted sheet must never show. All invented for this test.
const SECRET_NAME = 'Testperson Alphabeta';
const SECRET_LABEL = 'Ac ending 98765';

async function sampleFacts(api) {
  const facts = await api.confirmText(OPENING.sample_banks.en);
  facts.people = facts.people.map((p) => (p.id === 'p_mother' ? { ...p, label: SECRET_NAME } : p));
  facts.assets = facts.assets.map((a) => (a.id === 'a1' ? { ...a, label: SECRET_LABEL, amount: { state: 'present', value: { kind: 'exact', paise: 123456789 } } } : a));
  return facts;
}

for (const lang of ['en', 'hi']) {
  test(`sample visit sheet (${lang}) is a private, watermarked, redacted A4 PDF for one institution`, async ({ request }) => {
    const api = await guest(request);
    const TODAY = await serverToday(request);
    const facts = await sampleFacts(api);
    const res = await api.visitSheet({ facts, institution_id: 'kaveri', lang });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
    const text = pdfText(res.body);
    const flat = text.replace(/\s+/g, ' ');
    if (lang === 'en') {
      expect(flat).toContain('SAMPLE · fictional institutions and procedures · not real guidance');
      expect(flat).toContain('Redacted copy');
      expect(flat).toContain('Kaveri Gramin Bank (fictional)');
      expect(flat).toContain(`Printed: ${TODAY}`);
      expect(flat).toMatch(/Evaluated on: \d{4}-\d{2}-\d{2}/);
    } else {
      // Devanagari extraction from the PDF is shaped glyph-by-glyph, so match on Latin anchors and render PNGs.
      expect(flat).toContain('sample-banks-2026.1');
      expect(flat).toContain(TODAY);
    }
    // Only the chosen institution appears.
    expect(flat).not.toMatch(/Neelgiri|Saptarishi/);
    // Redaction: no names, labels or amounts.
    expect(flat).not.toContain(SECRET_NAME);
    expect(flat).not.toContain(SECRET_LABEL);
    expect(flat).not.toMatch(/12,34,567|1234567|12\.35? lakh/);
    const pages = render(`sample-kaveri-${lang}`, res.body);
    expect(pages.length).toBeGreaterThan(0);
  });
}

test('named-bank visit sheet shows no procedure, no watermark claim of being real, and a safe question', async ({ request }) => {
  const api = await guest(request);
  const facts = await api.confirmText(OPENING.named_banks.en);
  const res = await api.visitSheet({ facts, institution_id: 'hdfc', release_id: NAMED_RELEASE, lang: 'en' });
  expect(res.status).toBe(200);
  const flat = pdfText(res.body).replace(/\s+/g, ' ');
  expect(flat).toContain('HDFC Bank');
  expect(flat).not.toContain('SAMPLE ·');
  expect(flat).toMatch(/nominee/i);
  expect(flat).not.toMatch(/State Bank of India|ICICI/);
  render('named-hdfc-en', res.body);
});

test('a sheet limited to one asset of an institution leaves the others out', async ({ request }) => {
  const api = await guest(request);
  const facts = await api.confirmText(OPENING.sample_banks.en);
  const all = await api.visitSheet({ facts, institution_id: 'kaveri', asset_ids: ['a1'] });
  expect(all.status).toBe(200);
  expect(pdfText(all.body).replace(/\s+/g, ' ')).toContain('Where this stands');
  const none = await api.visitSheet({ facts, institution_id: 'kaveri', asset_ids: ['a2'] });
  // a2 belongs to Neelgiri, so the Kaveri sheet for it must carry no Kaveri claim section.
  const flat = pdfText(none.body).replace(/\s+/g, ' ');
  expect(flat).not.toContain('Where this stands');
});

test('printed and evaluated dates follow the Indian calendar date (Asia/Kolkata)', async ({ request }) => {
  // A family in India printing at 01:00 IST must not see yesterday's date. The server clock is the
  // source of "today" for sheets and plans, so it has to answer in the family's time zone.
  const api = await guest(request);
  const facts = await api.confirmText(OPENING.sample_banks.en);
  const res = await api.visitSheet({ facts, institution_id: 'kaveri', lang: 'en' });
  const flat = pdfText(res.body).replace(/\s+/g, ' ');
  expect(flat).toContain(`Printed: ${INDIA_TODAY()}`);
  expect(await serverToday(request)).toBe(INDIA_TODAY());
});
