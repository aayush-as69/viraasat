// Pure helpers for the reviewer console. The server enforces every rule; these only decide what to offer.

// Mirrors routes_review.ALLOWED. "editor", "reviewer" or "either" may make the move.
export const TRANSITIONS = {
  'draft>review': 'editor',
  'review>draft': 'editor',
  'review>approved': 'reviewer',
  'approved>suspended': 'either',
  'suspended>approved': 'reviewer',
  'approved>rolled_back': 'reviewer',
  'suspended>rolled_back': 'reviewer',
};

export const STATUS_TONE = { draft: '', review: 'info', approved: 'ok', suspended: 'warn', superseded: '', rolled_back: 'danger' };

/** Moves this person could ask for from `status`. `blockedReason` explains a move the server will refuse. */
export function availableTransitions(status, user, version = {}) {
  if (!user) return [];
  const out = [];
  for (const [pair, who] of Object.entries(TRANSITIONS)) {
    const [from, to] = pair.split('>');
    if (from !== status) continue;
    const allowed = who === 'either' ? user.is_policy_editor || user.is_policy_reviewer : who === 'editor' ? user.is_policy_editor : user.is_policy_reviewer;
    if (!allowed) continue;
    let blockedReason = null;
    if (to === 'approved') {
      const authors = new Set(version.authors || []);
      const submitters = new Set((version.history || []).filter((h) => h.to === 'review').map((h) => h.actor_user_id).filter(Boolean));
      if (authors.has(user.id) || submitters.has(user.id)) blockedReason = 'own_work';
    }
    out.push({ to, who, blockedReason });
  }
  return out;
}

/** Group a source check outcome into the three things a reviewer must never confuse. */
export function checkKind(outcome) {
  if (!outcome) return 'none';
  if (outcome.startsWith('fetched')) return 'fetch';
  if (outcome.startsWith('manual')) return 'manual';
  if (outcome === 'text_match' || outcome === 'passage_found') return 'text_match';
  if (outcome === 'passage_missing') return 'text_missing';
  return 'failed';
}

/**
 * A line diff for side-by-side display: each row has old and new text and a mark.
 * Uses an LCS table; long texts fall back to plain alignment so the console stays responsive.
 */
export function lineDiff(oldText, newText, maxLines = 600) {
  const a = (oldText || '').split(/\r?\n/);
  const b = (newText || '').split(/\r?\n/);
  if (!oldText) return b.map((line) => ({ old: '', new: line, mark: 'added' }));
  if (!newText) return a.map((line) => ({ old: line, new: '', mark: 'removed' }));
  if (a.length > maxLines || b.length > maxLines) {
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => ({ old: a[i] ?? '', new: b[i] ?? '', mark: a[i] === b[i] ? 'same' : 'changed' }));
  }
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rows.push({ old: a[i], new: b[j], mark: 'same' });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ old: a[i], new: '', mark: 'removed' });
      i++;
    } else {
      rows.push({ old: '', new: b[j], mark: 'added' });
      j++;
    }
  }
  while (i < m) rows.push({ old: a[i++], new: '', mark: 'removed' });
  while (j < n) rows.push({ old: '', new: b[j++], mark: 'added' });
  // Pair a removal directly followed by an addition into one "changed" row.
  const merged = [];
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k];
    const next = rows[k + 1];
    if (r.mark === 'removed' && next?.mark === 'added') {
      merged.push({ old: r.old, new: next.new, mark: 'changed' });
      k++;
    } else merged.push(r);
  }
  return merged;
}

/** Counts for the queue summary. */
export function diffCounts(rows) {
  const c = { same: 0, added: 0, removed: 0, changed: 0 };
  for (const r of rows) c[r.mark] = (c[r.mark] || 0) + 1;
  return c;
}

/** Validate a pasted release JSON before sending it. Returns {doc} or {error: i18nKey}. */
export function parseDraft(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { error: 'review.draft.err_json' };
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { error: 'review.draft.err_shape' };
  for (const k of ['release_id', 'version', 'mode', 'rules', 'citations', 'institutions']) if (!(k in doc)) return { error: 'review.draft.err_missing', field: k };
  return { doc };
}
