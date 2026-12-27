// The guided question flow: which question comes next, given the answers so far.
// Pure and deterministic. The current step lives in the URL (?step=...) so the browser Back button works.
// Tested in tests/unit/intake-guided.test.js.
//
// Step ids: 'deceased', 'add', 'accounts', 'will', 'representation', 'dispute', 'dispute_which', 'court', 'court_which',
// and per asset '<assetId>.<question>' (for example 'g1.holding').

export const KINDS = [
  { id: 'savings', category: 'bank_savings', product: 'savings', icon: 'bank', primary: true },
  { id: 'fd', category: 'deposit', product: 'fixed_deposit', icon: 'deposit', primary: true },
  { id: 'rd', category: 'deposit', product: 'recurring_deposit', icon: 'deposit', primary: true },
  { id: 'bank_unsure', category: 'bank_savings', product: 'account_unspecified', icon: 'bank', primary: true },
  { id: 'pf', category: 'epf_pension', product: 'provident_fund', icon: 'pension', primary: true },
  { id: 'current', category: 'bank_savings', product: 'current', icon: 'bank' },
  { id: 'pension', category: 'epf_pension', product: 'family_pension', icon: 'pension' },
  { id: 'insurance', category: 'life_insurance', product: 'policy_unspecified', icon: 'insurance' },
  { id: 'mutual_fund', category: 'mutual_fund', product: 'folio', icon: 'fund' },
  { id: 'demat', category: 'demat', product: 'demat_account', icon: 'demat' },
  { id: 'post_office', category: 'post_office', product: 'scheme_unspecified', icon: 'post' },
  { id: 'gov_benefit', category: 'government_benefit', product: 'scheme_unspecified', icon: 'government' },
  { id: 'other', category: 'other', product: 'other', icon: 'other' },
];

/** Institutions offered as answers. Names are public institution names, never personal data. */
export const INSTITUTIONS = {
  sample: [
    { id: 'kaveri', name: 'Kaveri Gramin Bank (fictional)' },
    { id: 'neelgiri', name: 'Neelgiri National Bank (fictional)' },
    { id: 'saptarishi', name: 'Saptarishi Bank (fictional)' },
  ],
  named: [
    { id: 'sbi', name: 'State Bank of India' },
    { id: 'hdfc', name: 'HDFC Bank' },
    { id: 'icici', name: 'ICICI Bank' },
    { id: 'pnb', name: 'Punjab National Bank' },
    { id: 'bob', name: 'Bank of Baroda' },
    { id: 'axis', name: 'Axis Bank' },
    { id: 'kotak', name: 'Kotak Mahindra Bank' },
    { id: 'canara', name: 'Canara Bank' },
  ],
  life_insurance: [{ id: 'lic', name: 'Life Insurance Corporation of India' }],
  epf_pension: [{ id: 'epfo', name: "Employees' Provident Fund Organisation" }],
  post_office: [{ id: 'indiapost', name: 'India Post' }],
};

export const RELATIONS = ['father', 'mother', 'spouse', 'son', 'daughter', 'brother', 'sister', 'grandparent', 'grandchild', 'other'];
export const MANDATES = ['either_or_survivor', 'former_or_survivor', 'latter_or_survivor', 'anyone_or_survivor', 'jointly'];
export const CLAIMANT_ROLES = ['nominee', 'surviving_holder', 'legal_heir', 'will_executor', 'guardian_of_minor', 'legal_representative', 'helper'];
export const REPRESENTATION = ['succession_certificate', 'legal_heir_certificate', 'probate', 'letters_of_administration'];

export function kindOf(id) {
  return KINDS.find((k) => k.id === id) || null;
}
const BANKISH = new Set(['bank_savings', 'deposit']);
export const isBankish = (k) => !!k && BANKISH.has(k.category);
export const isDeposit = (k) => !!k && k.category === 'deposit';
export const isHoldable = (k) => !!k && ['bank_savings', 'deposit', 'mutual_fund', 'demat', 'post_office'].includes(k.category);
export const isMandatable = (k) => !!k && ['bank_savings', 'deposit', 'post_office'].includes(k.category);
export const isNominable = (k) => !!k && !['government_benefit', 'other'].includes(k.category);
/** Outside banking we ask whether the family knows the holding exists, or it is something to ask about. */
export const needsExists = (k) => !!k && !BANKISH.has(k.category);

/**
 * Some institutions ask for different papers depending on the amount, mostly when there is no nominee
 * and no surviving joint holder. Ask for a rough figure only then; it is always optional.
 * This decides whether to ask, never what the procedure is (the engine decides that).
 */
export function amountRelevant(a, k = kindOf(a?.kind)) {
  if (!k || !['bank_savings', 'deposit', 'post_office'].includes(k.category)) return false;
  return a.nomination !== 'yes' && a.holding !== 'joint';
}

export function emptyAnswers() {
  return { deceasedId: undefined, people: [], assets: [] };
}

export function getAsset(answers, id) {
  return (answers.assets || []).find((a) => a.id === id) || null;
}

/** Ordered questions for one asset, given what has been answered so far. */
export function assetQuestions(a) {
  const k = kindOf(a.kind);
  const q = ['kind'];
  if (!k) return q;
  q.push('institution');
  if (needsExists(k)) q.push('exists');
  if (isHoldable(k)) {
    q.push('holding');
    if (a.holding === 'joint') {
      q.push('joint_holders');
      if (Array.isArray(a.jointHolders) && a.jointHolders.length) q.push('survivors');
      if (isMandatable(k)) q.push('mandate');
    }
  }
  if (isNominable(k)) {
    q.push('nomination');
    if (a.nomination === 'yes') q.push('nominees');
  }
  q.push('claimant');
  if (a.claimant && a.claimant !== 'unsure') q.push('claimant_role');
  q.push('minor');
  if (isDeposit(k)) q.push('maturity', 'early_closure');
  if (amountRelevant(a, k)) q.push('amount');
  return q;
}

export const CASE_STEPS = ['will', 'representation', 'dispute', 'dispute_which', 'court', 'court_which'];

/** Every step that applies now, in order. */
export function steps(answers) {
  const list = ['deceased'];
  const assets = answers.assets || [];
  for (const a of assets) for (const q of assetQuestions(a)) list.push(`${a.id}.${q}`);
  if (!assets.length) {
    list.push('add');
    return list;
  }
  list.push('accounts');
  list.push('will', 'representation', 'dispute');
  if (answers.dispute === 'yes' && assets.length > 1) list.push('dispute_which');
  list.push('court');
  if (answers.court === 'yes' && assets.length > 1) list.push('court_which');
  return list;
}

export function parseStep(step) {
  const s = String(step || '');
  const dot = s.indexOf('.');
  if (dot < 0) return { assetId: null, question: s };
  return { assetId: s.slice(0, dot), question: s.slice(dot + 1) };
}

const FIELD = {
  kind: 'kind',
  institution: 'institution',
  exists: 'exists',
  holding: 'holding',
  joint_holders: 'jointHolders',
  survivors: 'survivors',
  mandate: 'mandate',
  nomination: 'nomination',
  nominees: 'nominees',
  claimant: 'claimant',
  claimant_role: 'claimantRole',
  minor: 'minor',
  maturity: 'maturity',
  early_closure: 'earlyClosure',
  amount: 'amount',
};
const CASE_FIELD = { deceased: 'deceasedId', will: 'will', representation: 'representation', dispute: 'dispute', dispute_which: 'disputeAssets', court: 'court', court_which: 'courtAssets' };

export function answerOf(answers, step) {
  const { assetId, question } = parseStep(step);
  if (assetId) {
    const a = getAsset(answers, assetId);
    return a ? a[FIELD[question]] : undefined;
  }
  if (question === 'accounts') return answers.accountsDone ? true : undefined;
  return answers[CASE_FIELD[question]];
}

export function isAnswered(answers, step) {
  if (step === 'add') return false;
  return answerOf(answers, step) !== undefined;
}

export function isKnownStep(answers, step) {
  return step === 'add' || steps(answers).includes(step);
}

export function firstUnanswered(answers) {
  return steps(answers).find((s) => !isAnswered(answers, s)) || 'finish';
}

/** Where to go after answering `step`. 'finish' means the review page. */
export function nextStep(answers, step, { returnTo } = {}) {
  const list = steps(answers);
  const { assetId } = parseStep(step);
  const i = list.indexOf(step);
  if (i < 0) return firstUnanswered(answers);
  const next = list[i + 1];
  if (returnTo && assetId) {
    // Editing one account from the list or the review page: come back when that account's questions end.
    const nextAsset = next ? parseStep(next).assetId : null;
    if (nextAsset !== assetId) return returnTo;
  } else if (returnTo && !assetId) {
    return returnTo === 'accounts' ? 'accounts' : 'finish';
  }
  return next || 'finish';
}

export function prevStep(answers, step) {
  if (step === 'add') return (answers.assets || []).length ? 'accounts' : 'deceased';
  const list = steps(answers);
  const i = list.indexOf(step);
  if (i <= 0) return null; // first step: leave the flow (back to /start)
  return list[i - 1];
}

/** Progress for the visible "Question n of about m". */
export function progress(answers, step) {
  const list = steps(answers);
  const i = list.indexOf(step);
  return { index: i < 0 ? list.length : i + 1, total: list.length };
}

// ---------------------------------------------------------------- answer updates (pure)

function nextId(prefix, taken) {
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function newAssetId(answers) {
  return nextId('g', new Set((answers.assets || []).map((a) => a.id)));
}

export function personIdFor(answers, relation) {
  const taken = new Set(['p_user', ...(answers.people || []).map((p) => p.id)]);
  const base = `p_${relation}`;
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

/** Add a person by relation (no names are asked). Returns { answers, id }. */
export function addPerson(answers, relation, minor) {
  const id = personIdFor(answers, relation);
  const p = { id, relation };
  if (minor === 'yes' || minor === 'no') p.minor = minor;
  return { answers: { ...answers, people: [...(answers.people || []), p] }, id };
}

/** The person who died, chosen by relation. Reuses an existing person with that relation if there is one. */
export function setDeceased(answers, relation) {
  const existing = (answers.people || []).find((p) => p.relation === relation && p.id === answers.deceasedId)
    || (answers.people || []).find((p) => p.relation === relation);
  if (existing) return { ...answers, deceasedId: existing.id };
  const { answers: a2, id } = addPerson(answers, relation);
  return { ...a2, deceasedId: id };
}

export function deceasedRelation(answers) {
  return (answers.people || []).find((p) => p.id === answers.deceasedId)?.relation;
}

export function addAsset(answers, kind) {
  const id = newAssetId(answers);
  return { answers: { ...answers, assets: [...(answers.assets || []), { id, kind }] }, id };
}

export function removeAsset(answers, id) {
  const strip = (list) => (Array.isArray(list) ? list.filter((x) => x !== id) : list);
  return {
    ...answers,
    assets: (answers.assets || []).filter((a) => a.id !== id),
    disputeAssets: strip(answers.disputeAssets),
    courtAssets: strip(answers.courtAssets),
  };
}

/** Record the answer for a step. `value` is the raw answer, `'unsure'` for "I'm not sure". */
export function setAnswer(answers, step, value) {
  const { assetId, question } = parseStep(step);
  if (assetId) {
    const field = FIELD[question];
    if (!field) return answers;
    return { ...answers, assets: (answers.assets || []).map((a) => (a.id === assetId ? { ...a, [field]: value } : a)) };
  }
  if (question === 'deceased') return value === 'unsure' ? answers : setDeceased(answers, value);
  if (question === 'accounts') return { ...answers, accountsDone: true };
  const field = CASE_FIELD[question];
  if (!field) return answers;
  return { ...answers, [field]: value };
}

/** People who can be chosen as holders, nominees or claimants: everyone except the person who died. */
export function livingPeople(answers) {
  return [{ id: 'p_user', relation: 'self' }, ...(answers.people || []).filter((p) => p.id !== answers.deceasedId)];
}

/** Has enough been answered to build facts? Needs the person who died and at least one account with a kind. */
export function readyToReview(answers) {
  return !!answers.deceasedId && (answers.assets || []).some((a) => kindOf(a.kind));
}
