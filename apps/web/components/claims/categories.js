// Category UI data for adding and editing assets, leads and unconfirmed benefits.
// This is question wording and form layout only. It holds no procedure, document list, amount or cutoff:
// those come from the policy engine. The API has no GET /v1/categories route yet; if one appears, the form
// can take products from it (see useCategories in AssetForm.js) and these tables stay as the fallback.

export const CATEGORY_ORDER = [
  'bank_savings',
  'deposit',
  'life_insurance',
  'epf_pension',
  'mutual_fund',
  'demat',
  'unclaimed_deposit',
  'government_benefit',
  'post_office',
  'other',
];

// Products must match the engine's PRODUCTS table (apps/api/viraasat/engine/facts.py).
export const PRODUCTS = {
  bank_savings: ['savings', 'current', 'account_unspecified'],
  deposit: ['fixed_deposit', 'recurring_deposit'],
  life_insurance: ['term', 'endowment', 'money_back', 'ulip', 'policy_unspecified'],
  epf_pension: ['provident_fund', 'family_pension', 'linked_insurance', 'employment_lead'],
  mutual_fund: ['folio'],
  demat: ['demat_account'],
  unclaimed_deposit: ['udgam_search_lead'],
  government_benefit: ['nfbs', 'scheme_unspecified'],
  post_office: ['posb', 'td', 'rd', 'mis', 'scss', 'nsc', 'kvp', 'ppf', 'ssa', 'scheme_unspecified'],
  other: ['other'],
};

// Which confirmed-fact questions each category asks, in order. "joint" questions only show for joint holdings.
const JOINT = ['joint_holders', 'operating_mandate', 'surviving_holders'];
const SAFETY = ['minor_involved', 'dispute', 'court_restriction'];

export const FACT_FIELDS = {
  bank_savings: ['holding', ...JOINT, 'nomination', 'primary_claimant', 'will', 'representation', ...SAFETY, 'amount'],
  deposit: ['holding', ...JOINT, 'early_closure_requested', 'nomination', 'maturity_date', 'primary_claimant', 'will', 'representation', ...SAFETY, 'amount'],
  life_insurance: ['nomination', 'primary_claimant', 'will', ...SAFETY, 'amount'],
  epf_pension: ['nomination', 'primary_claimant', ...SAFETY],
  mutual_fund: ['holding', 'joint_holders', 'surviving_holders', 'nomination', 'primary_claimant', 'will', 'representation', ...SAFETY, 'amount'],
  demat: ['holding', 'joint_holders', 'surviving_holders', 'nomination', 'primary_claimant', 'will', 'representation', ...SAFETY],
  unclaimed_deposit: [],
  government_benefit: ['primary_claimant', ...SAFETY],
  post_office: ['holding', 'joint_holders', 'surviving_holders', 'nomination', 'maturity_date', 'primary_claimant', 'will', ...SAFETY, 'amount'],
  other: ['nomination', 'primary_claimant', ...SAFETY, 'amount'],
};

export const JOINT_ONLY = new Set(['joint_holders', 'operating_mandate', 'surviving_holders', 'early_closure_requested']);

// Category-specific questions kept in the asset's `details` (free detail the rules do not read).
// type: select (options), text (short, no numbers asked for), date.
export const DETAIL_QUESTIONS = {
  bank_savings: [{ key: 'passbook', type: 'select', options: ['have', 'not_found', 'not_sure'] }],
  deposit: [{ key: 'receipt', type: 'select', options: ['have', 'not_found', 'not_sure'] }],
  life_insurance: [
    { key: 'claim_intimation', type: 'select', options: ['not_yet', 'sent', 'not_sure'] },
    { key: 'intimation_date', type: 'date', showIf: { key: 'claim_intimation', value: 'sent' } },
    { key: 'insurer_reply', type: 'select', options: ['none', 'acknowledged', 'asked_for_more', 'decided', 'not_sure'] },
    { key: 'policy_document', type: 'select', options: ['have', 'not_found', 'not_sure'] },
  ],
  epf_pension: [
    { key: 'employer', type: 'text' },
    { key: 'scheme_body', type: 'select', options: ['epfo', 'other_fund', 'not_sure'] },
    { key: 'employer_followup', type: 'select', options: ['not_asked', 'asked', 'replied'] },
    { key: 'employment_records', type: 'select', options: ['have', 'not_found', 'not_sure'] },
  ],
  mutual_fund: [
    { key: 'fund_house', type: 'text' },
    { key: 'registrar', type: 'select', options: ['cams', 'kfintech', 'not_sure'] },
    { key: 'holding_format', type: 'select', options: ['statement', 'demat', 'not_sure'] },
    { key: 'transmission_request', type: 'select', options: ['not_started', 'submitted', 'not_sure'] },
  ],
  demat: [
    { key: 'depository', type: 'select', options: ['nsdl', 'cdsl', 'not_sure'] },
    { key: 'participant', type: 'text' },
    { key: 'transmission_status', type: 'select', options: ['not_started', 'submitted', 'completed', 'not_sure'] },
  ],
  unclaimed_deposit: [
    { key: 'searched', type: 'select', options: ['not_yet', 'searched', 'not_sure'] },
    { key: 'search_date', type: 'date', showIf: { key: 'searched', value: 'searched' } },
    { key: 'search_result', type: 'select', options: ['possible_match', 'no_match', 'not_sure'], showIf: { key: 'searched', value: 'searched' } },
    { key: 'bank_named', type: 'text', showIf: { key: 'search_result', value: 'possible_match' } },
  ],
  government_benefit: [
    { key: 'state', type: 'text' },
    { key: 'office', type: 'text' },
    { key: 'application', type: 'select', options: ['not_started', 'submitted', 'not_sure'] },
  ],
  post_office: [
    { key: 'office', type: 'text' },
    { key: 'form_version', type: 'text' },
    { key: 'passbook', type: 'select', options: ['have', 'not_found', 'not_sure'] },
  ],
  other: [{ key: 'description', type: 'text' }],
};

// Institution names offered as typing suggestions only. Choosing one does not attach a procedure:
// only an institution listed in the active policy release can match a reviewed rule.
export const INSTITUTION_SUGGESTIONS = {
  life_insurance: ['Life Insurance Corporation of India (LIC)'],
  epf_pension: ["Employees' Provident Fund Organisation (EPFO)"],
  post_office: ['India Post'],
};

// Official services the family can use themselves. Viraasat links to them and never searches on their behalf.
export const OFFICIAL_LINKS = {
  unclaimed_deposit: [{ key: 'udgam', url: 'https://udgam.rbi.org.in/', faq: 'https://rbi.org.in/scripts/FS_FAQs.aspx?Id=166&fn=2' }],
};

// Categories whose entries start as leads (not a confirmed holding) unless the family says otherwise.
export const DEFAULT_LEAD = new Set(['unclaimed_deposit', 'epf_pension', 'government_benefit']);

// A post office entry needs the actual scheme before any procedure can apply.
export const REQUIRES_PRODUCT_CHOICE = new Set(['post_office']);

// Categories that can link a search lead to a known holding (no double counting).
export const LINKABLE = { unclaimed_deposit: ['bank_savings', 'deposit'] };

export const RELATIONS = ['mother', 'father', 'spouse', 'son', 'daughter', 'brother', 'sister', 'grandmother', 'grandfather', 'other'];
export const CLAIMANT_ROLES = ['nominee', 'surviving_holder', 'legal_heir', 'will_executor', 'guardian_of_minor', 'legal_representative'];
export const MANDATES = ['either_or_survivor', 'former_or_survivor', 'latter_or_survivor', 'anyone_or_survivor', 'jointly'];
export const REPRESENTATIONS = ['probate', 'letters_of_administration', 'succession_certificate', 'legal_heir_certificate'];
export const LEAD_STATUSES = ['known', 'unresolved', 'ruled_out'];

/** Discovery prompts on /home. Each suggests a category to add; none implies Viraasat looked anywhere. */
export const DISCOVERY = [
  { key: 'passbooks', category: 'bank_savings', icon: 'bank' },
  { key: 'statements', category: 'deposit', icon: 'deposit' },
  { key: 'policy_receipts', category: 'life_insurance', icon: 'insurance' },
  { key: 'employment', category: 'epf_pension', icon: 'pension' },
  { key: 'correspondence', category: 'other', icon: 'letter' },
  { key: 'unclaimed', category: 'unclaimed_deposit', icon: 'search' },
];
