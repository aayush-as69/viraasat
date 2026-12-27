// Local, explainable suggestions about a document the family has added. Pure functions; no network.
//
// Every suggestion carries the page and the exact text it came from, so the screen can highlight it.
// Suggestions are only suggestions: the person confirms every match. Text extraction and OCR cannot
// tell whether a document is genuine, and nothing here claims to.
//
// Page model shared by PDF text layers, OCR and manual entry:
//   { n: 1-based page number, text, items: [{start, end, x, y, w, h, conf?}], width, height }
// Item coordinates are in page units with the origin at the top-left (PDF points or image pixels).

// ------------------------------------------------------------------ building pages

/** Turn pdf.js text items (getTextContent().items) into a page. viewport: {width, height} at scale 1. */
export function pageFromPdfItems(items, viewport, n = 1) {
  let text = '';
  const out = [];
  for (const it of items || []) {
    if (typeof it.str !== 'string') continue;
    const t = it.transform || [1, 0, 0, 1, 0, 0];
    const h = Math.abs(it.height || t[3] || 0);
    const w = Math.abs(it.width || 0);
    if (it.str.length) {
      const start = text.length;
      text += it.str;
      out.push({ start, end: text.length, x: t[4], y: viewport.height - t[5] - h, w, h });
    }
    text += it.hasEOL ? '\n' : it.str.length ? ' ' : '';
  }
  return { n, text: text.replace(/[ \t]+\n/g, '\n').trimEnd(), items: out, width: viewport.width, height: viewport.height };
}

/** Turn server OCR words ({text, left, top, width, height, conf, line}) into a page. */
export function pageFromOcrWords(words, size, n = 1) {
  let text = '';
  let line = null;
  const items = [];
  for (const w of words || []) {
    if (!w || typeof w.text !== 'string' || !w.text) continue;
    if (line !== null) text += w.line === line ? ' ' : '\n';
    line = w.line;
    const start = text.length;
    text += w.text;
    items.push({ start, end: text.length, x: w.left, y: w.top, w: w.width, h: w.height, conf: typeof w.conf === 'number' ? w.conf : null });
  }
  return { n, text, items, width: size?.width || 0, height: size?.height || 0 };
}

/** Typed text, one page per form feed or "--- page ---" separator. No geometry. */
export function pagesFromManual(text) {
  const parts = String(text || '').split(/\f|\n-{3,}\s*page\s*-{3,}\n/i);
  return parts.map((t, i) => ({ n: i + 1, text: t, items: [], width: 0, height: 0 }));
}

/** Boxes on a page that cover the character range [start, end). */
export function boxesFor(page, start, end) {
  if (!page?.items?.length) return [];
  return page.items.filter((it) => it.start < end && it.end > start).map(({ x, y, w, h }) => ({ x, y, w, h }));
}

// ------------------------------------------------------------------ masking identifiers

const AADHAAR_LIKE = /(?<![\dX])(\d{4})([ -]?)(\d{4})\2(\d{4})(?![\dX])/g;
const LONG_NUMBER = /(?<![\dX])\d{9,18}(?![\dX])/g;
const PAN_LIKE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;

/**
 * Mask identity and account numbers before anything is kept, keeping only the last four characters.
 * Length is preserved, so offsets into the text (and the highlight boxes) stay valid.
 */
export function maskIdentifiers(text) {
  let count = 0;
  let out = String(text || '').replace(AADHAAR_LIKE, (_, a, sep, b, c) => {
    count++;
    return `XXXX${sep}XXXX${sep}${c}`;
  });
  out = out.replace(LONG_NUMBER, (m) => {
    count++;
    return 'X'.repeat(m.length - 4) + m.slice(-4);
  });
  out = out.replace(PAN_LIKE, (m) => {
    count++;
    return 'XXXXXX' + m.slice(6);
  });
  return { text: out, count };
}

export function maskPages(pages) {
  let count = 0;
  const masked = (pages || []).map((p) => {
    const m = maskIdentifiers(p.text);
    count += m.count;
    return { ...p, text: m.text };
  });
  return { pages: masked, count };
}

// ------------------------------------------------------------------ document type

// Words that commonly appear on each kind of document. Strong cues (3) name the document; weak cues (1)
// only hint at it. These ids match the policy engine's document ids; other ids are simply not suggested.
const S = 3;
const W = 1;
export const TYPE_CUES = {
  'death-certificate': [
    [S, /death\s+certificate/i],
    [S, /certificate\s+of\s+death/i],
    [S, /मृत्यु\s*(?:का\s*)?प्रमाण/],
    [W, /registration\s+of\s+births\s+and\s+deaths/i],
    [W, /date\s+of\s+death/i],
    [W, /मृत्यु\s*की\s*तिथि|मृत्यु\s*तिथि/],
  ],
  'minor-birth-certificate': [
    [S, /birth\s+certificate/i],
    [S, /certificate\s+of\s+birth/i],
    [S, /जन्म\s*(?:का\s*)?प्रमाण/],
    [W, /date\s+of\s+birth/i],
  ],
  'claimant-photo-id': [
    [S, /election\s+commission\s+of\s+india/i],
    [S, /electors?\s+photo\s+identity\s+card/i],
    [S, /driving\s+licen[cs]e/i],
    [S, /republic\s+of\s+india[\s\S]{0,40}passport|\bpassport\s+no/i],
    [S, /permanent\s+account\s+number/i],
    [S, /मतदाता\s*(?:फोटो\s*)?पहचान\s*पत्र/],
    [W, /identity\s+card/i],
    [W, /income\s+tax\s+department/i],
    [W, /पहचान\s*पत्र/],
  ],
  'claimant-address-proof': [
    [S, /electricity\s+bill/i],
    [S, /ration\s+card/i],
    [S, /राशन\s*कार्ड/],
    [W, /utility\s+bill|water\s+bill|gas\s+connection/i],
    [W, /address\s+proof/i],
    [W, /पता\s*प्रमाण/],
  ],
  'claimant-kyc-letter': [
    [S, /\bkyc\b[\s\S]{0,40}(acknowledg|letter|updated)/i],
    [S, /know\s+your\s+customer/i],
    [W, /\bkyc\b/i],
  ],
  'passbook-or-statement': [
    [S, /statement\s+of\s+account/i],
    [S, /account\s+statement/i],
    [S, /\bpassbook\b/i],
    [S, /पासबुक|खाता\s*विवरण/],
    [W, /opening\s+balance|closing\s+balance/i],
    [W, /withdrawals?\s+deposits?|debit\s+credit/i],
  ],
  'fd-receipt': [
    [S, /fixed\s+deposit\s+(receipt|advice)/i],
    [S, /term\s+deposit\s+(receipt|advice)/i],
    [S, /सावधि\s*जमा|जमा\s*रसीद/],
    [W, /fixed\s+deposit|term\s+deposit/i],
    [W, /maturity\s+(date|value|amount)/i],
  ],
  'rd-passbook': [
    [S, /recurring\s+deposit/i],
    [S, /आवर्ती\s*जमा/],
  ],
  'indemnity-bond': [
    [S, /letter\s+of\s+indemnity|indemnity\s+bond/i],
    [S, /क्षतिपूर्ति/],
    [W, /indemnif/i],
  ],
  'affidavit-heirs': [
    [S, /affidavit[\s\S]{0,80}legal\s+heirs?/i],
    [S, /शपथ\s*पत्र|शपथपत्र/],
    [W, /\baffidavit\b/i],
    [W, /legal\s+heirs?|वारिस/i],
  ],
  'disclaimer-other-heirs': [
    [S, /letter\s+of\s+disclaimer|deed\s+of\s+relinquishment/i],
    [S, /अस्वीकरण|अनापत्ति/],
    [W, /no\s+objection|relinquish/i],
  ],
  'succession-certificate': [
    [S, /succession\s+certificate/i],
    [S, /उत्तराधिकार\s*प्रमाण/],
  ],
  probate: [
    [S, /\bprobate\b/i],
    [S, /प्रोबेट/],
  ],
  'letters-of-administration': [
    [S, /letters?\s+of\s+administration/i],
    [S, /प्रशासन\s*पत्र/],
  ],
  'survivor-request': [[S, /surviv(?:or|ing)\s+(?:account\s+)?holder/i]],
};

function firstMatch(pages, re) {
  for (const p of pages) {
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
    const g = new RegExp(re.source, flags);
    const m = g.exec(p.text || '');
    if (m && m[0].trim()) return { page: p.n, start: m.index, end: m.index + m[0].length, text: m[0] };
  }
  return null;
}

/**
 * Suggest document types. catalog: the gathering items ({key, document_id}) the family is preparing.
 * Returns [{document_id, score, confidence: 'likely'|'possible', evidence, keys}] best first.
 */
export function suggestTypes(pages, catalog = []) {
  const out = [];
  for (const [docId, cues] of Object.entries(TYPE_CUES)) {
    let score = 0;
    const evidence = [];
    for (const [weight, re] of cues) {
      const m = firstMatch(pages, re);
      if (m) {
        score += weight;
        evidence.push(m);
      }
    }
    if (!score) continue;
    const keys = catalog.filter((c) => c.document_id === docId).map((c) => c.key);
    out.push({ document_id: docId, score, confidence: score >= S ? 'likely' : 'possible', evidence, keys });
  }
  return out.sort((a, b) => b.score - a.score || a.document_id.localeCompare(b.document_id));
}

// ------------------------------------------------------------------ legibility

// Letters (Latin, Devanagari), digits, common punctuation and spaces count as readable.
const READABLE = /[\p{L}\p{M}\p{N}\s.,:;'"()\-/&%₹#@+*]/u;

export function legibility(pages, { source, imageSize } = {}) {
  const issues = [];
  const total = (pages || []).reduce((n, p) => n + (p.text || '').trim().length, 0);
  if (!total) {
    issues.push({ code: source === 'pdf_text' ? 'no_text_layer' : 'no_text', page: null, evidence: [] });
    return issues;
  }
  for (const p of pages) {
    const t = (p.text || '').trim();
    if (t.length > 0 && t.length < 30) issues.push({ code: 'little_text', page: p.n, evidence: [{ page: p.n, start: 0, end: (p.text || '').length, text: t }] });
    else if (!t.length && pages.length > 1) issues.push({ code: 'blank_page', page: p.n, evidence: [] });
    if (t.length >= 20) {
      const chars = [...t];
      const odd = chars.filter((c) => !READABLE.test(c) || c === '\uFFFD').length;
      if (odd / chars.length > 0.2) issues.push({ code: 'garbled', page: p.n, evidence: [{ page: p.n, start: 0, end: Math.min((p.text || '').length, 80), text: t.slice(0, 80) }] });
    }
    const scored = (p.items || []).filter((it) => typeof it.conf === 'number' && it.conf >= 0);
    if (scored.length >= 5) {
      const low = scored.filter((it) => it.conf < 60);
      if (low.length / scored.length > 0.3) {
        issues.push({
          code: 'low_confidence',
          page: p.n,
          ratio: Math.round((low.length / scored.length) * 100),
          evidence: low.slice(0, 8).map((it) => ({ page: p.n, start: it.start, end: it.end, text: p.text.slice(it.start, it.end) })),
        });
      }
    }
  }
  if (imageSize && Math.max(imageSize.width || 0, imageSize.height || 0) > 0 && Math.max(imageSize.width, imageSize.height) < 900) {
    issues.push({ code: 'low_resolution', page: 1, evidence: [] });
  }
  return issues;
}

// ------------------------------------------------------------------ duplicates and mismatches

export function duplicates(file, files) {
  return (files || [])
    .filter((f) => f.id !== file.id && f.sha256 && f.sha256 === file.sha256)
    .map((f) => ({ code: 'exact_duplicate', other: f.id, otherName: f.name, evidence: [] }));
}

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function iso(y, m, d) {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Dates written on the page, as ISO strings with their location. Devanagari digits are understood. */
export function findDates(pages) {
  const found = [];
  const devanagari = (s) => s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966));
  for (const p of pages || []) {
    const text = devanagari(p.text || '');
    const pats = [
      [/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)/g, (m) => iso(+m[3], +m[2], +m[1])],
      [/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g, (m) => iso(+m[1], +m[2], +m[3])],
      [/(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})(?!\d)/g, (m) => (MONTHS[m[2].toLowerCase()] ? iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]) : null)],
    ];
    for (const [re, conv] of pats) {
      for (const m of text.matchAll(re)) {
        const date = conv(m);
        if (date) found.push({ date, page: p.n, start: m.index, end: m.index + m[0].length, text: (p.text || '').slice(m.index, m.index + m[0].length) });
      }
    }
  }
  return found;
}

/**
 * Possible mismatches between the document and what it is linked to, or the confirmed facts.
 * linked: gathering items this file is linked to ({key, document_id}).
 */
export function mismatches({ types, linked = [], facts, pages }) {
  const out = [];
  const best = types.find((t) => t.confidence === 'likely');
  for (const item of linked) {
    const supports = types.some((t) => t.document_id === item.document_id);
    if (best && !supports && best.document_id !== item.document_id) {
      out.push({ code: 'type_differs', itemKey: item.key, document_id: item.document_id, suggested: best.document_id, evidence: best.evidence.slice(0, 2) });
    }
  }
  const dod = facts?.date_of_death;
  const isDeathDoc = types.some((t) => t.document_id === 'death-certificate' && t.confidence === 'likely') || linked.some((i) => i.document_id === 'death-certificate');
  if (isDeathDoc && dod?.state === 'present' && typeof dod.value === 'string') {
    const dates = findDates(pages);
    if (dates.length && !dates.some((d) => d.date === dod.value)) {
      out.push({ code: 'date_differs', expected: dod.value, evidence: dates.slice(0, 4).map(({ page, start, end, text }) => ({ page, start, end, text })) });
    }
  }
  return out;
}

/** Everything the review panel shows, each with a stable id so a dismissal sticks. */
export function analyse({ file, pages, files = [], catalog = [], linked = [], facts = null, source, imageSize, masked = 0 }) {
  const list = [];
  const types = suggestTypes(pages || [], catalog);
  for (const t of types.slice(0, 3)) list.push({ id: `type:${t.document_id}`, kind: 'type', ...t });
  for (const l of legibility(pages || [], { source, imageSize })) list.push({ id: `legibility:${l.code}:${l.page ?? ''}`, kind: 'legibility', ...l });
  for (const d of duplicates(file, files)) list.push({ id: `duplicate:${d.other}`, kind: 'duplicate', ...d });
  for (const m of mismatches({ types, linked, facts, pages })) list.push({ id: `mismatch:${m.code}:${m.itemKey || ''}`, kind: 'mismatch', ...m });
  if (masked > 0) list.push({ id: 'masked', kind: 'masked', code: 'numbers_masked', count: masked, evidence: [] });
  const dismissed = new Set(file?.dismissed || []);
  return list.filter((s) => !dismissed.has(s.id));
}
