// Pure claim and tracker logic. No React, no network. Unit-tested in tests/unit/claims-logic.test.js.
// The engine decides procedures; this file only arranges what the engine returned and validates what the family records.

export const HAVE_STATES = ['have_paper', 'attached', 'checked'];

/** Coverage filter buckets on /claims. Each engine result carries `coverage`. */
export const COVERAGE_BUCKETS = {
  reviewed: ['reviewed', 'sample', 'no_matching_rule'],
  research_pending: ['research_pending'],
  tracking_only: ['tracking_only'],
};

export function coverageBucket(coverage) {
  for (const [bucket, values] of Object.entries(COVERAGE_BUCKETS)) if (values.includes(coverage)) return bucket;
  return 'tracking_only';
}

export function filterByCoverage(results, bucket) {
  if (!bucket || bucket === 'all') return results;
  return results.filter((r) => coverageBucket(r.coverage) === bucket);
}

export function coverageCounts(results) {
  const out = { all: results.length, reviewed: 0, research_pending: 0, tracking_only: 0 };
  for (const r of results) out[coverageBucket(r.coverage)] += 1;
  return out;
}

/** The reason codes that mean "do not rely on this policy right now". */
export const POLICY_NOTICE_CODES = ['policy_suspended', 'policy_superseded', 'policy_stale'];

/**
 * What blocks a claim, in the order a person should see it. Each blocker is {kind, ...}.
 * kinds: handoff, conflict, missing_approval, policy_notice, missing_fact, no_procedure, documents
 */
export function blockersFor(result, statuses = {}) {
  if (!result) return [];
  const out = [];
  if (result.handoff) out.push({ kind: 'handoff', handoff: result.handoff });
  for (const c of result.conflicts || []) out.push({ kind: 'conflict', fact: c.fact || c });
  if (result.reason_code === 'policy_not_approved' || result.missing_approval) out.push({ kind: 'missing_approval' });
  if (POLICY_NOTICE_CODES.includes(result.reason_code)) out.push({ kind: 'policy_notice', code: result.reason_code });
  for (const f of result.missing_conditions || []) out.push({ kind: 'missing_fact', fact: f });
  if (result.status === 'coverage_unavailable' && !out.length) out.push({ kind: 'no_procedure', coverage: result.coverage });
  if (result.status === 'supported_procedure') {
    const s = checklistSummary(result.checklist, statuses);
    if (s.requiredGroups > s.preparedGroups) out.push({ kind: 'documents', remaining: s.requiredGroups - s.preparedGroups });
  }
  return out;
}

function itemHave(item, statuses) {
  return HAVE_STATES.includes(statuses?.[item.key]?.state);
}

/**
 * Count checklist groups the family has prepared. All-of needs every item of one set; any-one-of and
 * alternative sets count once when one complete set is ready. Optional and conditional groups never count
 * toward progress, so optional extras cannot inflate it.
 */
export function checklistSummary(checklist = [], statuses = {}) {
  let requiredGroups = 0;
  let preparedGroups = 0;
  let optionalGroups = 0;
  let conditionalGroups = 0;
  const items = [];
  for (const g of checklist || []) {
    const sets = g.sets || [];
    for (const set of sets) for (const it of set) items.push({ ...it, group_id: g.group_id, group_type: g.type, group_state: g.state, have: itemHave(it, statuses) });
    if (g.state === 'optional' || g.type === 'optional') {
      optionalGroups += 1;
      continue;
    }
    if (g.state === 'not_needed') continue;
    if (g.state === 'may_be_needed') {
      conditionalGroups += 1;
      continue;
    }
    requiredGroups += 1;
    let ready;
    if (g.type === 'any_one_of') ready = sets.some((set) => set.some((it) => itemHave(it, statuses)));
    else ready = sets.some((set) => set.length > 0 && set.every((it) => itemHave(it, statuses)));
    if (ready) preparedGroups += 1;
  }
  return { requiredGroups, preparedGroups, optionalGroups, conditionalGroups, items };
}

/** One row per claim for the list on /claims, joined with the family's tracker state. */
export function claimRows(plan, claims = {}, statuses = {}) {
  if (!plan) return [];
  return (plan.results || []).map((r) => {
    const c = claims[r.asset_id] || {};
    return {
      assetId: r.asset_id,
      title: r.title,
      status: r.status,
      coverage: r.coverage,
      bucket: coverageBucket(r.coverage),
      category: r.category,
      nextAction: r.next_action,
      stage: c.stage || 'preparing',
      blockers: blockersFor(r, statuses),
      sample: (r.sources || []).some((s) => s.sample) || r.coverage === 'sample',
    };
  });
}

// ---------------------------------------------------------------- Tracker

export const VERIFICATION = ['user_reported', 'institution_verified'];
export const EVENT_KINDS = ['stage', 'communication', 'correction'];
export const CHANNELS = ['visit', 'letter', 'phone', 'email', 'online', 'other'];

/** Valid next stages from the API's transition table (GET /v1/claims/transitions). */
export function nextStages(transitions, stage) {
  return transitions?.transitions?.[stage || 'preparing'] || [];
}

/**
 * Validate a draft event before it is recorded. Returns {ok, errors[]} with error codes (translated by the UI).
 * - stage changes must follow the transition table
 * - institution-verified needs a linked document (key of a document the family holds)
 * - an institution-stated deadline can only be recorded as institution-verified
 * - the event date cannot be in the future
 */
export function validateEvent(draft, { transitions, stage, today }) {
  const errors = [];
  const kind = draft.kind || 'stage';
  if (!EVENT_KINDS.includes(kind)) errors.push('kind');
  if (!draft.date || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) errors.push('date_missing');
  else if (today && draft.date > today) errors.push('date_future');
  if (!draft.reportedBy) errors.push('reporter_missing');
  if (!VERIFICATION.includes(draft.verification)) errors.push('verification');
  if (draft.verification === 'institution_verified' && !draft.documentKey) errors.push('document_needed');
  if (draft.deadline) {
    if (draft.verification !== 'institution_verified') errors.push('deadline_needs_verification');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.deadline)) errors.push('deadline_format');
  }
  if (kind === 'stage') {
    if (!draft.to) errors.push('stage_missing');
    else if (!nextStages(transitions, stage).includes(draft.to)) errors.push('stage_invalid');
  }
  if (kind === 'correction') {
    if (!draft.corrects) errors.push('corrects_missing');
  }
  if (draft.note && draft.note.length > 500) errors.push('note_long');
  return { ok: errors.length === 0, errors };
}

/**
 * Stages a correction may move to. Correcting the latest stage change may restore its starting stage or pick
 * another valid move from that starting stage. Correcting an older entry fixes its details only.
 */
export function correctionStages(transitions, events, seq) {
  const ev = events.find((e) => e.seq === seq);
  if (!ev) return [];
  const latestStage = [...events].reverse().find((e) => (e.kind || 'stage') !== 'communication' && e.to !== e.from);
  if (!latestStage || latestStage.seq !== seq) return [];
  const from = ev.from || 'preparing';
  return [from, ...nextStages(transitions, from).filter((s) => s !== ev.to)];
}

/** Build the event object recorded through CLAIM_EVENT. The reducer adds seq, from and recordedAt. */
export function buildEvent(draft, currentStage) {
  const kind = draft.kind || 'stage';
  const to = kind === 'communication' ? currentStage : kind === 'correction' ? draft.to || currentStage : draft.to;
  const ev = {
    kind,
    to,
    date: draft.date,
    reportedBy: draft.reportedBy,
    verification: draft.verification,
    note: (draft.note || '').trim().slice(0, 500),
  };
  if (draft.channel) ev.channel = draft.channel;
  if (draft.direction) ev.direction = draft.direction;
  if (draft.documentKey) ev.documentKey = draft.documentKey;
  if (draft.deadline && draft.verification === 'institution_verified') ev.deadline = draft.deadline;
  if (kind === 'correction') ev.corrects = draft.corrects;
  return ev;
}

/** Events in the order they happened (event date, then the order they were recorded). Corrections stay visible. */
export function timeline(events = []) {
  const correctedBy = {};
  for (const e of events) if (e.kind === 'correction' && e.corrects) correctedBy[e.corrects] = e.seq;
  return [...events]
    .map((e) => ({ ...e, correctedBy: correctedBy[e.seq] || null }))
    .sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1));
}

/** The institution's own status, kept apart from readiness and authority review. */
export function institutionStatus(transitions, events = []) {
  const inst = transitions?.institution_stages || [];
  const corrected = new Set(events.filter((e) => e.kind === 'correction').map((e) => e.corrects));
  const last = [...events].reverse().find((e) => !corrected.has(e.seq) && inst.includes(e.to) && (e.kind || 'stage') !== 'communication');
  return last ? { stage: last.to, verification: last.verification, date: last.date, seq: last.seq } : null;
}

/**
 * Institution-stated deadlines for POST /v1/plans/gathering. Only institution-verified events with a linked
 * document count. Family follow-up dates are reminders and are never sent as deadlines.
 */
export function verifiedDeadlines(claims = {}) {
  const out = [];
  for (const [assetId, c] of Object.entries(claims)) {
    const corrected = new Set((c.events || []).filter((e) => e.kind === 'correction').map((e) => e.corrects));
    for (const e of c.events || []) {
      if (corrected.has(e.seq)) continue;
      if (e.deadline && e.verification === 'institution_verified' && e.documentKey) {
        out.push({ asset_id: assetId, date: e.deadline, label: e.note || 'Date given by the institution', verified: true });
      }
    }
  }
  return out;
}

/** Family-chosen reminders: claim follow-up dates plus any general reminders. Never deadlines. */
export function familyReminders(claims = {}, reminders = []) {
  const out = [];
  for (const [assetId, c] of Object.entries(claims)) {
    if (c.followUp?.date && !c.followUp.done) out.push({ id: `claim:${assetId}`, assetId, date: c.followUp.date, label: c.followUp.label || '', snoozed: c.followUp.snoozedFrom || null });
  }
  for (const r of reminders || []) {
    const date = r?.snoozed_until || r?.remind_on || r?.date;
    if (r && date && !r.done && !r.done_at) out.push({ id: r.id, assetId: r.assetId || r.asset_id || null, date, label: r.label || r.title || '', stated: r.kind === 'institution_stated_date', asWritten: r.as_written || '' });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Add days to a YYYY-MM-DD date (for snooze). */
export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- References

/**
 * A claim reference is kept redacted. Only letters, digits, "/" and "-" (4–24 characters) are accepted, and only
 * the last four characters are stored. Long all-digit strings that look like Aadhaar, card or account numbers are refused.
 */
export function redactReference(input) {
  const raw = String(input || '').trim().replace(/\s+/g, '');
  if (!raw) return { ok: false, error: 'empty' };
  if (!/^[A-Za-z0-9/-]{4,24}$/.test(raw)) return { ok: false, error: 'pattern' };
  const digitsOnly = raw.replace(/[/-]/g, '');
  if (/^\d+$/.test(digitsOnly) && digitsOnly.length >= 9) return { ok: false, error: 'looks_sensitive' };
  return { ok: true, value: `••••${raw.slice(-4)}` };
}

// ---------------------------------------------------------------- Conditions

/** Text for a category detail answer: its label and the answer as the family gave it. */
export function detailText(spec, f, t, pick) {
  const label = spec ? pick(spec.label) : '';
  if (!f || f.state === 'unknown') return { label, value: t('assets.tri.unknown') };
  if (f.state === 'absent') return { label, value: t('common.no') };
  const v = f.value;
  if (spec?.type === 'enum' && spec.values?.[v]) return { label, value: pick(spec.values[v]) };
  if (typeof v === 'boolean') return { label, value: v ? t('common.yes') : t('common.no') };
  return { label, value: String(v ?? '') };
}

/** Humanise a condition from the engine trace into {key, vars} for t(). Fact conditions show the confirmed value. */
export function describeCondition(cond, asset) {
  if (!cond) return null;
  if (cond.fact) {
    const f = asset?.[cond.fact];
    return { kind: 'fact', fact: cond.fact, state: f?.state || 'unknown', value: f?.value };
  }
  if (cond.detail) {
    const f = asset?.details?.[cond.detail];
    return { kind: 'detail', detail: cond.detail, state: f?.state || 'unknown', value: f?.value };
  }
  if (cond.op === 'nominee_is_minor') return { kind: 'check', key: 'claims.cond.nominee_minor_checked' };
  if (cond.op && cond.op.startsWith('aggregate_')) return { kind: 'check', key: 'claims.cond.aggregate_compared', figure: cond.figure };
  return { kind: 'check', key: 'claims.cond.other_checked' };
}

/** Deduplicate matched conditions by fact so each confirmed fact is listed once. */
export function uniqueConditions(conds = []) {
  const seen = new Set();
  const out = [];
  for (const c of conds) {
    const k = c.fact ? `f:${c.fact}` : `o:${c.op}:${c.figure || ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

/** Order "What can I do today?" actions exactly as the engine ranked them and group them by tier. */
export const TIER_OF_RANK = { 1: 'deadline', 2: 'unblocks', 3: 'question', 4: 'simple', 5: 'lead' };

export function groupToday(today = []) {
  const groups = [];
  for (const a of today) {
    const tier = TIER_OF_RANK[a.rank] || 'simple';
    let g = groups.at(-1);
    if (!g || g.tier !== tier) {
      g = { tier, actions: [] };
      groups.push(g);
    }
    g.actions.push(a);
  }
  return groups;
}
