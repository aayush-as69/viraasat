// Pure helpers for the review page: highlighting the person's own words, grouping proposals by account,
// tracking decisions and building the POST /v1/intake/confirm body. Tested in tests/unit/intake-review.test.js.

/** Kinds of proposal, as shown to the person. */
export function proposalKind(p) {
  if (p.proposed?.state === 'conflicting' || p.kind === 'contradiction') return 'contradiction';
  if (p.kind === 'lead') return 'lead';
  if (p.kind === 'estimate' || p.proposed?.estimate) return 'estimate';
  if (p.proposed?.state === 'unknown' || p.kind === 'unknown_from_context') return 'unknown';
  return 'explicit';
}

/**
 * Split text into segments for highlighting. spans: [{start, end, ...}] (overlaps are merged).
 * Returns [{ text, mark: bool, active: bool }]. `activeSpans` are drawn with stronger emphasis.
 * Spans that do not match the text are ignored (the API verified them; this is a second guard).
 */
export function segments(text, spans = [], activeSpans = []) {
  const len = text.length;
  const clean = (list) =>
    list
      .filter((s) => Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= 0 && s.end <= len && s.start < s.end)
      .filter((s) => s.text === undefined || text.slice(s.start, s.end) === s.text)
      .map((s) => [s.start, s.end])
      .sort((a, b) => a[0] - b[0]);
  const merge = (list) => {
    const out = [];
    for (const [s, e] of list) {
      const last = out.at(-1);
      if (last && s <= last[1]) last[1] = Math.max(last[1], e);
      else out.push([s, e]);
    }
    return out;
  };
  const marks = merge(clean([...spans, ...activeSpans]));
  const active = merge(clean(activeSpans));
  const isActive = (s, e) => active.some(([as, ae]) => s < ae && e > as);
  // cut at every boundary of marks and active spans
  const cuts = new Set([0, len]);
  for (const [s, e] of [...marks, ...active]) {
    cuts.add(s);
    cuts.add(e);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const s = points[i];
    const e = points[i + 1];
    if (s === e) continue;
    const mark = marks.some(([ms, me]) => s >= ms && e <= me);
    const seg = { text: text.slice(s, e), mark, active: mark && isActive(s, e) };
    const last = out.at(-1);
    if (last && last.mark === seg.mark && last.active === seg.active) last.text += seg.text;
    else out.push(seg);
  }
  return out;
}

const SENTENCE_END = /[.!?।\n]/;

/** The sentence(s) that contain the spans, as [start, end], so a card can show the words in context. */
export function excerptRange(text, spans) {
  const valid = (spans || []).filter((s) => Number.isInteger(s.start) && Number.isInteger(s.end) && s.end <= text.length);
  if (!valid.length) return [0, 0];
  let start = Math.min(...valid.map((s) => s.start));
  let end = Math.max(...valid.map((s) => s.end));
  while (start > 0 && !SENTENCE_END.test(text[start - 1])) start--;
  while (end < text.length && !SENTENCE_END.test(text[end])) end++;
  if (end < text.length) end++; // keep the full stop
  while (start < end && /\s/.test(text[start])) start++;
  return [start, end];
}

/** Proposals for each account, in description order. Unknown asset ids go to `orphans`. */
export function groupByAsset(extraction) {
  const groups = new Map();
  for (const a of extraction?.assets || []) groups.set(a.id, []);
  const orphans = [];
  for (const p of extraction?.proposals || []) {
    if (groups.has(p.asset_id)) groups.get(p.asset_id).push(p);
    else orphans.push(p);
  }
  return { groups, orphans };
}

export function removedAssets(assetEdits = []) {
  return new Set(assetEdits.filter((e) => e.remove).map((e) => e.asset_id));
}

/** Proposals that still need a decision (proposals on removed accounts are rejected automatically). */
export function undecided(extraction, decisions = {}, assetEdits = []) {
  const removed = removedAssets(assetEdits);
  return (extraction?.proposals || []).filter((p) => !removed.has(p.asset_id) && !decisions[p.id]);
}

/** A contradiction cannot simply be accepted: the person has to choose one answer or mark it unknown. */
export function decisionValid(p, d) {
  if (!d) return false;
  if (d.action === 'accept') return proposalKind(p) !== 'contradiction';
  if (d.action === 'reject') return true;
  if (d.action === 'edit') return !!d.value && typeof d.value === 'object' && d.value.state !== 'conflicting';
  return false;
}

export function needsDeceased(extraction, deceasedId) {
  return !(deceasedId || extraction?.deceased_id);
}

/** Everything the confirm button waits for. */
export function readiness(extraction, review) {
  const { decisions = {}, assetEdits = [], newAssets = [], deceasedId } = review;
  const open = undecided(extraction, decisions, assetEdits);
  const invalid = (extraction?.proposals || []).filter((p) => decisions[p.id] && !decisionValid(p, decisions[p.id]));
  const removed = removedAssets(assetEdits);
  const liveAssets = (extraction?.assets || []).filter((a) => !removed.has(a.id)).length + newAssets.length;
  const missingDeceased = needsDeceased(extraction, deceasedId);
  const total = (extraction?.proposals || []).filter((p) => !removed.has(p.asset_id)).length;
  return {
    total,
    decided: total - open.length,
    open: open.map((p) => p.id),
    invalid: invalid.map((p) => p.id),
    missingDeceased,
    liveAssets,
    ready: open.length === 0 && invalid.length === 0 && !missingDeceased,
  };
}

/** Upsert one asset edit: merge `set` fields, or mark removal. */
export function upsertAssetEdit(assetEdits = [], assetId, patch) {
  const list = assetEdits.filter((e) => e.asset_id !== assetId);
  const prev = assetEdits.find((e) => e.asset_id === assetId) || { asset_id: assetId };
  if (patch === 'remove') return [...list, { asset_id: assetId, remove: true, set: prev.set }];
  if (patch === 'restore') return prev.set ? [...list, { asset_id: assetId, set: prev.set }] : list;
  const set = { ...(prev.set || {}), ...patch };
  for (const k of Object.keys(set)) if (set[k] === undefined) delete set[k];
  return [...list, { asset_id: assetId, ...(prev.remove ? { remove: true } : {}), set }];
}

/** The body for POST /v1/intake/confirm. */
export function confirmBody(text, extraction, review, revision) {
  const { decisions = {}, assetEdits = [], peopleEdits = [], newAssets = [], deceasedId } = review;
  const removed = removedAssets(assetEdits);
  const all = {};
  for (const p of extraction?.proposals || []) {
    if (removed.has(p.asset_id)) all[p.id] = { action: 'reject' };
    else if (decisions[p.id]) {
      const d = decisions[p.id];
      all[p.id] = d.action === 'edit' ? { action: 'edit', value: d.value } : { action: d.action };
    }
  }
  return {
    text,
    extraction,
    decisions: all,
    asset_edits: assetEdits.map((e) => (e.remove ? { asset_id: e.asset_id, remove: true } : { asset_id: e.asset_id, set: e.set || {} })),
    people_edits: peopleEdits,
    new_assets: newAssets,
    deceased_id: deceasedId || extraction?.deceased_id || null,
    revision,
  };
}

/** People available in review: the extraction's people plus people added during review. */
export function reviewPeople(extraction, peopleEdits = [], deceasedId) {
  const map = new Map();
  for (const p of extraction?.people || []) map.set(p.id, { ...p });
  for (const e of peopleEdits) {
    if (e.remove) map.delete(e.id);
    else map.set(e.id, { ...(map.get(e.id) || {}), ...e });
  }
  const dead = deceasedId || extraction?.deceased_id;
  return [...map.values()].map((p) => ({ ...p, is_deceased: dead ? p.id === dead : !!p.is_deceased }));
}

export function newPersonId(people, relation) {
  const taken = new Set(people.map((p) => p.id));
  const base = `p_${relation}`;
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}
