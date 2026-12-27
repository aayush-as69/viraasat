// Pure helpers for the in-claim assistant. No React, no network: tested in tests/unit/letters-ask-logic.test.js.

/** Answer kinds whose text is an approved explanation and may be read aloud on the device. */
export const SPEAKABLE_KINDS = ['explain', 'evidence'];

/** The assistant API accepts en, hi and hi-Latn. Other UI languages ask in their fallback. */
export function apiLang(locale) {
  if (locale === 'en' || locale === 'hi' || locale === 'hi-Latn') return locale;
  if (locale === 'mr') return 'hi';
  return 'en';
}

/** External AI may be asked to pick passages only with consent AND a ready provider. */
export function aiAvailability(capabilities) {
  const consented = Boolean(capabilities?.consents?.includes('external_ai'));
  const ready = capabilities?.providers?.gemini?.state === 'ready';
  return { consented, ready, usable: consented && ready };
}

/** Text that may be spoken: only approved explanations, never facts, names, missing lists or sources. */
export function speakableText(answer, pick) {
  if (!answer || !SPEAKABLE_KINDS.includes(answer.kind)) return '';
  return pick(answer.text) || '';
}

/**
 * Matched conditions as fact labels, without trusting the operator: the engine
 * reports leaves of negated conditions too, so the UI shows which facts were
 * checked and the person's own confirmed value, never a value implied by an operator.
 */
export function matchedFacts(matched) {
  const seen = new Set();
  const out = [];
  for (const m of matched || []) {
    const key = m.fact || m.op;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, isFact: Boolean(m.fact) });
  }
  return out;
}

/** The family's own progress across claims, from the evaluated plan and the local claim tracker. */
export function progressSummary(plan, claims, tasks, reminders) {
  const results = plan?.results || [];
  const rows = results.map((r) => {
    const c = claims?.[r.asset_id];
    const last = c?.events?.length ? c.events[c.events.length - 1] : null;
    return {
      asset_id: r.asset_id,
      title: r.title,
      status: r.status,
      category: r.category,
      coverage: r.coverage,
      stage: c?.stage || 'preparing',
      lastEventAt: last ? last.date || last.on || last.recordedAt || null : null,
      openTasks: (tasks || []).filter((t) => t.asset_id === r.asset_id && t.status !== 'done').length,
    };
  });
  const openTasks = (tasks || []).filter((t) => t.status !== 'done').length;
  const openReminders = (reminders || []).filter((r) => !r.done_at).length;
  const stages = {};
  for (const r of rows) stages[r.stage] = (stages[r.stage] || 0) + 1;
  return { rows, openTasks, openReminders, stages, leads: (plan?.leads || []).length };
}
