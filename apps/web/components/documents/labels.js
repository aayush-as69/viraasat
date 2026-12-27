// Display helpers for checklist items. They only label what the engine returned; they decide nothing.

export const DOC_STATES = ['have_paper', 'missing', 'attached', 'needs_checking', 'replaced', 'expired', 'not_applicable'];

const RELATIONS = ['self', 'father', 'mother', 'brother', 'sister', 'spouse', 'son', 'daughter', 'grandmother'];
const ROLES = ['deceased', 'claimant', 'nominee', 'surviving_holder', 'guardian', 'other_heirs', 'legal_representative', 'account'];

/** Who an item concerns, in words: "your mother", "your father (who died)", "the Kaveri … account". */
export function concernsLabel({ t, pick }, facts, plan, item) {
  const who = item.concerns_person || '';
  if (who.startsWith('asset:')) {
    const id = who.slice(6);
    const r = plan?.results?.find((x) => x.asset_id === id);
    return r ? t('documents.concerns.account_of', { title: pick(r.title) }) : t('documents.concerns.account');
  }
  if (who.includes(':')) {
    const role = who.split(':')[0];
    return ROLES.includes(role) ? t(`documents.concerns.${role}`) : t('documents.concerns.someone');
  }
  const person = facts?.people?.find((p) => p.id === who);
  if (person) {
    const rel = RELATIONS.includes(person.relation_to_user) ? person.relation_to_user : 'other';
    const base = t(`documents.rel.${rel}`);
    return person.is_deceased ? t('documents.concerns.deceased_person', { who: base }) : base;
  }
  return ROLES.includes(item.concerns) ? t(`documents.concerns.${item.concerns}`) : t('documents.concerns.someone');
}

export function formLabel(t, form) {
  const known = ['original', 'copy', 'original_and_copy', 'self_attested_copy', 'certified_copy', 'not_specified'];
  return t(`documents.form.${known.includes(form) ? form : 'not_specified'}`);
}

/** The engine's group type and state, explained. */
export function groupLabel(t, type, state) {
  if (state === 'optional' || type === 'optional') return t('documents.group.optional');
  if (state === 'not_needed') return t('documents.group.not_needed');
  if (state === 'may_be_needed') return t('documents.group.may_be_needed');
  if (type === 'conditional') return t('documents.group.conditional_required');
  if (type === 'any_one_of') return t('documents.group.any_one_of');
  if (type === 'alternative_sets') return t('documents.group.alternative_sets');
  return t('documents.group.all_of');
}

export function groupTone(type, state) {
  if (state === 'optional' || type === 'optional' || state === 'not_needed') return 'optional';
  if (state === 'may_be_needed') return 'maybe';
  return 'required';
}

export function statusLabel(t, s) {
  return t(`documents.status.${DOC_STATES.includes(s) ? s : 'missing'}`);
}

export function statusTone(s) {
  if (s === 'have_paper' || s === 'attached') return 'ok';
  if (s === 'needs_checking' || s === 'expired') return 'warn';
  if (s === 'replaced') return 'info';
  return '';
}

export function iconFor(item) {
  const c = item.concerns;
  if (c === 'account') return 'bank';
  if (c === 'deceased') return 'document';
  if (['claimant', 'nominee', 'surviving_holder', 'guardian', 'other_heirs'].includes(c)) return 'people';
  return 'document';
}

export function claimTitle(pick, gathering, plan, assetId) {
  const c = gathering?.claims?.find((x) => x.asset_id === assetId) || plan?.results?.find((x) => x.asset_id === assetId);
  return c ? pick(c.title) : assetId;
}

export function institutionName(facts, plan, institutionId) {
  const a = facts?.assets?.find((x) => x.institution?.id === institutionId);
  return a?.institution?.name || institutionId;
}
