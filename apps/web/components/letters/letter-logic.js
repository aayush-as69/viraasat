// Pure helpers for the letter reader, drafts, tasks and reminders. No React, no network.
// Tested in tests/unit/letters-logic.test.js. Nothing here decides a procedure: the API reads the letter.

export function newId(prefix) {
  const rnd =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
  return `${prefix}_${rnd}`;
}

/** Lines with their 1-based numbers, as the API counts them (it splits on line breaks). */
export function numberedLines(text) {
  return String(text || '')
    .split(/\r\n|\r|\n/)
    .map((line, i) => ({ n: i + 1, text: line }));
}

/** Normalise pasted or extracted text the same way before review: unify line breaks, trim trailing spaces. */
export function normaliseText(text) {
  return String(text || '')
    .replace(/\r\n|\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

/** A reference written in the letter ("Ref: ABC/123"), offered for the person to confirm; never required. */
export function guessReference(text) {
  const m = String(text || '').match(/\b(?:Ref(?:erence)?|संदर्भ)\s*(?:No\.?|सं\.?)?\s*[:.\-]\s*([A-Za-z0-9][A-Za-z0-9/_.\-]{2,39})/i);
  return m ? m[1] : '';
}

/**
 * Redaction keeps one line per line for nearly every letter. When a pattern spans a line break the
 * line numbers would shift, so the reader then analyses the confirmed text instead and says so.
 */
export function redactionKeepsLines(original, redacted) {
  return numberedLines(original).length === numberedLines(redacted).length;
}

/** Original line for a request, from the text the person confirmed (the API may have read a redacted copy). */
export function originalLine(confirmedText, n, fallback) {
  const line = numberedLines(confirmedText)[n - 1];
  return line && line.text.trim() ? line.text.trim() : fallback || '';
}

/**
 * Dated chronology for a draft, built from the claim's own recorded events and the letter itself.
 * `stageLabel(stage)` returns the stage name in the draft's language.
 */
export function buildChronology({ claim, letter, stageLabel, labels }) {
  const rows = [];
  for (const ev of claim?.events || []) {
    const date = String(ev.date || ev.on || ev.recordedAt || '').slice(0, 10);
    if (!date) continue;
    const what = [stageLabel(ev.to), ev.note ? String(ev.note).slice(0, 120) : ''].filter(Boolean).join(': ');
    rows.push({ id: `ev-${ev.seq ?? rows.length}`, date, what, source: 'claim' });
  }
  if (letter?.letter_date) rows.push({ id: 'letter-dated', date: letter.letter_date, what: labels.letterDated, source: 'letter' });
  if (letter?.received_on) rows.push({ id: 'letter-received', date: letter.received_on, what: labels.letterReceived, source: 'letter' });
  return rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The letter's own date line, if it is written as dd/mm/yyyy or yyyy-mm-dd near the top. */
export function guessLetterDate(text) {
  const head = numberedLines(text).slice(0, 8).map((l) => l.text).join('\n');
  const m = head.match(/\b(?:Date|Dated|दिनांक|तारीख़?)\s*[:.\-]?\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/i);
  if (m) return isoDate(+m[3], +m[2], +m[1]);
  const iso = head.match(/\b(?:Date|Dated|दिनांक)\s*[:.\-]?\s*(\d{4})-(\d{2})-(\d{2})\b/i);
  return iso ? isoDate(+iso[1], +iso[2], +iso[3]) : '';
}

function isoDate(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900)) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Suggestions the person may turn into tasks or reminders, one by one. Nothing is created here.
 * An institution's written date stays labelled as stated in the letter; a period ("within 30 days")
 * is never turned into a calendar date by Viraasat — the family picks its own reminder date.
 */
export function suggestionsFromAnalysis(analysis) {
  const out = [];
  for (const r of analysis?.requests || []) {
    out.push({ key: `task-${r.line}`, type: 'task', line: r.line, documents: r.documents || [], text: r.text });
    for (const [i, d] of (r.dates || []).entries()) {
      if (d.kind === 'stated_date' && d.iso) {
        out.push({ key: `stated-${r.line}-${i}`, type: 'reminder', kind: 'institution_stated_date', line: r.line, date: d.iso, as_written: d.text });
      } else if (d.kind === 'stated_period') {
        out.push({ key: `period-${r.line}-${i}`, type: 'reminder', kind: 'family_reminder', line: r.line, date: '', as_written: d.text, needs_family_date: true });
      }
    }
  }
  out.push({ key: 'follow-up', type: 'reminder', kind: 'family_reminder', line: null, date: '', as_written: '', needs_family_date: true, follow_up: true });
  return out;
}

export function makeTask({ title, asset_id, letter_id, line, detail = '' }) {
  return {
    id: newId('t'),
    asset_id: asset_id || null,
    title: String(title).slice(0, 160),
    detail: String(detail).slice(0, 400),
    status: 'open',
    due_on: null,
    source: 'letter',
    source_letter_id: letter_id || null,
    source_line: line ?? null,
    created_at: new Date().toISOString(),
    completed_at: null,
  };
}

/**
 * kind is 'institution_stated_date' only for a date written in the letter; anything the family picks
 * is a 'family_reminder' and is never shown as an official deadline.
 */
export function makeReminder({ title, asset_id, letter_id, remind_on, kind = 'family_reminder', as_written = '', line = null }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(remind_on || ''))) throw new Error('A reminder needs a date (YYYY-MM-DD).');
  return {
    id: newId('r'),
    asset_id: asset_id || null,
    title: String(title).slice(0, 160),
    remind_on,
    kind: kind === 'institution_stated_date' ? 'institution_stated_date' : 'family_reminder',
    as_written: String(as_written || '').slice(0, 80),
    source_letter_id: letter_id || null,
    source_line: line,
    snoozed_until: null,
    done_at: null,
    created_at: new Date().toISOString(),
  };
}

export function makeLetterRecord({ issuer, asset_id, text, received_on, letter_date, reference, analysis, analysed_redacted }) {
  return {
    id: newId('l'),
    issuer: String(issuer).slice(0, 120),
    asset_id: asset_id || null,
    text,
    received_on: received_on || null,
    letter_date: letter_date || null,
    reference: reference || '',
    analysed_redacted: Boolean(analysed_redacted),
    requests: (analysis?.requests || []).map((r) => ({
      line: r.line,
      text: r.text,
      documents: r.documents,
      dates: r.dates,
      evidence_ids: (r.evidence || []).flatMap((e) => e.citations || []),
      has_gap: Boolean(r.gaps?.length),
      scope: r.scope || 'this_letter_only',
    })),
    flags: (analysis?.flags || []).map((f) => ({ line: f.line, matched: f.matched })),
    plan_fingerprint: analysis?.plan_fingerprint || null,
    sample: Boolean(analysis?.sample),
    drafts: [],
    created_at: new Date().toISOString(),
  };
}

/** Placeholders still present in a draft, so the person can see what to fill before using it. */
export function remainingPlaceholders(body) {
  const found = String(body || '').match(/\[[^\]\n]{2,200}\]/g) || [];
  return [...new Set(found)];
}

export function draftFileName(kind, today) {
  return `viraasat-draft-${kind}-${String(today || '').slice(0, 10) || 'undated'}.txt`;
}
