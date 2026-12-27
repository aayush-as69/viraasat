// Local document suggestions: every suggestion points at the text it came from; nothing is decided for the person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../lib/doc-suggest.js';

const page = (text, n = 1) => ({ n, text, items: [], width: 0, height: 0 });
const CATALOG = [
  { key: 'death-certificate|p_father', document_id: 'death-certificate' },
  { key: 'claimant-photo-id|p_mother', document_id: 'claimant-photo-id' },
  { key: 'passbook-or-statement|asset:a1', document_id: 'passbook-or-statement' },
];

test('identity and account numbers are masked, keeping length and the last four digits', () => {
  const src = 'Aadhaar 1234 5678 9012 and 123456789012, a/c 00112233445566, PAN ABCDE1234F, date 12/03/2026';
  const m = D.maskIdentifiers(src);
  assert.equal(m.text.length, src.length);
  assert.ok(m.text.includes('XXXX XXXX 9012'));
  assert.ok(m.text.includes('XXXXXXXX9012'));
  assert.ok(m.text.includes('XXXXXXXXXX5566'));
  assert.ok(m.text.includes('XXXXXX234F'));
  assert.ok(m.text.includes('12/03/2026'), 'dates are left alone');
  assert.ok(!/\d{5,}/.test(m.text.replace(/X+\d{4}/g, '')));
  assert.equal(m.count, 4);
});

test('a death certificate is suggested with the words behind it, in English or Hindi', () => {
  const en = D.suggestTypes([page('GOVERNMENT OF SAMPLE STATE\nDEATH CERTIFICATE\nDate of death: 02/10/2026')], CATALOG);
  assert.equal(en[0].document_id, 'death-certificate');
  assert.equal(en[0].confidence, 'likely');
  assert.deepEqual(en[0].keys, ['death-certificate|p_father']);
  const ev = en[0].evidence[0];
  assert.equal(ev.page, 1);
  assert.equal('GOVERNMENT OF SAMPLE STATE\nDEATH CERTIFICATE'.slice(ev.start, ev.end), 'DEATH CERTIFICATE');
  const hi = D.suggestTypes([page('नमूना राज्य\nमृत्यु प्रमाण पत्र')], CATALOG);
  assert.equal(hi[0].document_id, 'death-certificate');
});

test('weak cues give only a possible suggestion; unrelated text gives none', () => {
  const weak = D.suggestTypes([page('Date of death mentioned in a letter')]);
  assert.equal(weak[0].confidence, 'possible');
  assert.deepEqual(D.suggestTypes([page('A shopping list: rice, dal, tea')]), []);
});

test('evidence points to the right page', () => {
  const s = D.suggestTypes([page('cover letter', 1), page('STATEMENT OF ACCOUNT\nOpening balance', 2)], CATALOG);
  assert.equal(s[0].document_id, 'passbook-or-statement');
  assert.equal(s[0].evidence[0].page, 2);
});

test('legibility: no text layer, little text, garbled text, low OCR confidence, small image', () => {
  assert.equal(D.legibility([page('')], { source: 'pdf_text' })[0].code, 'no_text_layer');
  assert.equal(D.legibility([page('   ')], { source: 'server_ocr' })[0].code, 'no_text');
  assert.equal(D.legibility([page('DEATH')])[0].code, 'little_text');
  assert.ok(D.legibility([page('©®¶§¤¥¦¨ª«¬¯°±²³´µ·¸¹º»¼½¾¿×÷ some')]).some((i) => i.code === 'garbled'));
  const words = Array.from({ length: 10 }, (_, i) => ({ text: `w${i}`, left: i * 10, top: 0, width: 8, height: 8, conf: i < 5 ? 30 : 90, line: '1.1.1' }));
  const ocr = D.pageFromOcrWords(words, { width: 2000, height: 1500 });
  const low = D.legibility([ocr]).find((i) => i.code === 'low_confidence');
  assert.equal(low.ratio, 50);
  assert.equal(low.evidence[0].text, 'w0');
  assert.ok(D.legibility([page('Some readable text that is long enough here')], { imageSize: { width: 640, height: 480 } }).some((i) => i.code === 'low_resolution'));
  assert.deepEqual(D.legibility([page('Some readable text that is long enough here')]), []);
});

test('exact duplicates are found by hash', () => {
  const files = [{ id: 'f1', sha256: 'aa', name: 'a' }, { id: 'f2', sha256: 'aa', name: 'b' }, { id: 'f3', sha256: 'bb' }];
  assert.deepEqual(D.duplicates(files[0], files).map((d) => d.other), ['f2']);
  assert.deepEqual(D.duplicates(files[2], files), []);
});

test('a mismatch is raised when a file looks like another document than the one it is linked to', () => {
  const pages = [page('STATEMENT OF ACCOUNT\nOpening balance 100')];
  const types = D.suggestTypes(pages, CATALOG);
  const m = D.mismatches({ types, linked: [CATALOG[0]], pages });
  assert.equal(m[0].code, 'type_differs');
  assert.equal(m[0].suggested, 'passbook-or-statement');
  assert.ok(m[0].evidence.length);
  assert.deepEqual(D.mismatches({ types, linked: [CATALOG[2]], pages }), []);
});

test('a death certificate whose dates differ from the confirmed date of death is flagged, with the dates found', () => {
  const pages = [page('DEATH CERTIFICATE\nDate of death: 02/10/2026\nRegistered on 5 October 2026')];
  const types = D.suggestTypes(pages);
  const facts = { date_of_death: { state: 'present', value: '2026-09-30' } };
  const m = D.mismatches({ types, facts, pages });
  assert.equal(m[0].code, 'date_differs');
  assert.deepEqual(m[0].evidence.map((e) => e.text), ['02/10/2026', '5 October 2026']);
  assert.deepEqual(D.mismatches({ types, facts: { date_of_death: { state: 'present', value: '2026-10-02' } }, pages }), []);
  assert.deepEqual(D.mismatches({ types, facts: { date_of_death: { state: 'unknown' } }, pages }), []);
});

test('Devanagari digits in dates are read', () => {
  assert.equal(D.findDates([page('मृत्यु तिथि ०२/१०/२०२६')])[0].date, '2026-10-02');
});

test('pdf.js text items become a page with boxes that a highlight can use', () => {
  const items = [
    { str: 'DEATH', transform: [12, 0, 0, 12, 50, 700], width: 40, height: 12, hasEOL: false },
    { str: 'CERTIFICATE', transform: [12, 0, 0, 12, 95, 700], width: 80, height: 12, hasEOL: true },
    { str: 'Name', transform: [10, 0, 0, 10, 50, 680], width: 30, height: 10, hasEOL: false },
  ];
  const p = D.pageFromPdfItems(items, { width: 595, height: 842 }, 1);
  assert.equal(p.text, 'DEATH CERTIFICATE\nName');
  const s = D.suggestTypes([p]);
  const ev = s[0].evidence[0];
  const boxes = D.boxesFor(p, ev.start, ev.end);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].x, 50);
  assert.equal(boxes[0].y, 842 - 700 - 12, 'y is measured from the top');
});

test('OCR words keep lines and offsets', () => {
  const p = D.pageFromOcrWords(
    [
      { text: 'DEATH', left: 1, top: 2, width: 3, height: 4, conf: 95, line: '1.1.1' },
      { text: 'CERTIFICATE', left: 5, top: 2, width: 3, height: 4, conf: 95, line: '1.1.1' },
      { text: 'Name', left: 1, top: 9, width: 3, height: 4, conf: 95, line: '1.1.2' },
    ],
    { width: 100, height: 100 },
  );
  assert.equal(p.text, 'DEATH CERTIFICATE\nName');
  assert.equal(p.text.slice(p.items[1].start, p.items[1].end), 'CERTIFICATE');
});

test('manual entry splits pages on a separator', () => {
  const ps = D.pagesFromManual('first\n--- page ---\nsecond');
  assert.deepEqual(ps.map((p) => p.text), ['first', 'second']);
});

test('analyse combines suggestions and respects dismissals', () => {
  const file = { id: 'f1', sha256: 'aa', dismissed: [] };
  const pages = [page('DEATH CERTIFICATE\nDate of death 02/10/2026')];
  const all = D.analyse({ file, pages, files: [file, { id: 'f2', sha256: 'aa', name: 'copy' }], catalog: CATALOG, masked: 1 });
  assert.deepEqual(all.map((s) => s.kind).sort(), ['duplicate', 'masked', 'type']);
  const after = D.analyse({ file: { ...file, dismissed: ['type:death-certificate'] }, pages, catalog: CATALOG });
  assert.ok(!after.some((s) => s.id === 'type:death-certificate'));
});
