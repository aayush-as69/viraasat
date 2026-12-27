// Pure helpers for adding and editing assets in confirmed facts. Unit-tested in tests/unit/claims-assets.test.js.
// Every save produces a whole new facts object; the reducer gives it a new revision (CONFIRM_FACTS).
import { DEFAULT_LEAD, FACT_FIELDS, JOINT_ONLY, PRODUCTS } from './categories.js';

const ALL_FACT_FIELDS = [
  'holding',
  'joint_holders',
  'surviving_holders',
  'operating_mandate',
  'nomination',
  'primary_claimant',
  'minor_involved',
  'will',
  'representation',
  'dispute',
  'court_restriction',
  'amount',
  'maturity_date',
  'early_closure_requested',
];

const clone = (o) => JSON.parse(JSON.stringify(o));

export function newAssetId(facts) {
  let max = 0;
  for (const a of facts?.assets || []) {
    const m = /^a(\d+)$/.exec(a.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  let n = max + 1;
  const ids = new Set((facts?.assets || []).map((a) => a.id));
  while (ids.has(`a${n}`)) n += 1;
  return `a${n}`;
}

export function blankAsset(facts, category = 'bank_savings') {
  const asset = {
    id: newAssetId(facts),
    category,
    product: PRODUCTS[category]?.at(-1) || 'other',
    institution: { id: 'unknown', name: '' },
    label: '',
    lead_status: DEFAULT_LEAD.has(category) ? 'unresolved' : 'known',
    details: {},
  };
  for (const f of ALL_FACT_FIELDS) asset[f] = { state: 'unknown' };
  return asset;
}

/** Copy of an asset ready for the form, with every fact present (unknown when missing). */
export function assetToForm(asset) {
  const a = clone(asset);
  for (const f of ALL_FACT_FIELDS) if (!a[f]) a[f] = { state: 'unknown' };
  a.details = a.details || {};
  a.institution = a.institution || { id: 'unknown', name: '' };
  return a;
}

/** Change the category of a draft, keeping answers that still apply. */
export function changeCategory(form, category) {
  const a = clone(form);
  a.category = category;
  if (!PRODUCTS[category].includes(a.product)) a.product = PRODUCTS[category].at(-1);
  const keep = new Set(FACT_FIELDS[category]);
  for (const f of ALL_FACT_FIELDS) if (!keep.has(f)) a[f] = { state: 'unknown' };
  a.details = {};
  if (category !== 'unclaimed_deposit') delete a.linked_asset_id;
  return a;
}

/** Make a draft consistent before it is saved: questions that do not apply go back to unknown. */
export function formToAsset(form) {
  const a = clone(form);
  const fields = new Set(FACT_FIELDS[a.category] || []);
  const joint = a.holding?.state === 'present' && a.holding.value === 'joint';
  for (const f of ALL_FACT_FIELDS) {
    if (!fields.has(f) || (JOINT_ONLY.has(f) && !joint)) a[f] = { state: 'unknown' };
    const v = a[f];
    if (v.state === 'present' && (v.value === undefined || v.value === null || v.value === '' || (Array.isArray(v.value) && !v.value.length))) a[f] = { state: 'unknown' };
    if (f === 'nomination' && v.state === 'present' && !(v.value?.nominees || []).length) a[f] = { state: 'unknown' };
    if (f === 'amount' && v.state === 'present' && (!v.value || v.value.kind === 'unknown')) a[f] = { state: 'unknown' };
    if (a[f].state !== 'present' && a[f].state !== 'conflicting') delete a[f].value;
  }
  const details = {};
  for (const [k, v] of Object.entries(a.details || {})) {
    if (v === '' || v === null || v === undefined) continue;
    details[k] = typeof v === 'string' ? v.trim().slice(0, 120) : v;
  }
  a.details = details;
  a.label = (a.label || '').trim().slice(0, 80);
  a.institution = { id: a.institution?.id || 'unknown', name: (a.institution?.name || '').trim().slice(0, 120) };
  if (!a.linked_asset_id) delete a.linked_asset_id;
  return a;
}

/** Insert or replace an asset by id. Converting a lead into a known holding keeps the same id, so no duplicate. */
export function upsertAsset(facts, asset) {
  const f = clone(facts);
  const i = f.assets.findIndex((a) => a.id === asset.id);
  if (i >= 0) f.assets[i] = clone(asset);
  else f.assets.push(clone(asset));
  return f;
}

export function setLeadStatus(facts, assetId, status) {
  const f = clone(facts);
  const a = f.assets.find((x) => x.id === assetId);
  if (a) a.lead_status = status;
  return f;
}

/** Remove an asset; links from search leads to it are cleared rather than left dangling. */
export function removeAsset(facts, assetId) {
  const f = clone(facts);
  f.assets = f.assets.filter((a) => a.id !== assetId);
  for (const a of f.assets) if (a.linked_asset_id === assetId) delete a.linked_asset_id;
  return f;
}

/** Add a person (relation only, no name needed). Returns {facts, id}. */
export function addPerson(facts, { relation, label = '', minor }) {
  const f = clone(facts);
  const base = `p_${relation || 'person'}`;
  const ids = new Set(f.people.map((p) => p.id));
  let id = base;
  let n = 2;
  while (ids.has(id)) id = `${base}_${n++}`;
  const p = { id, relation_to_user: relation || 'unknown', label: String(label).trim().slice(0, 60), is_app_user: false, is_deceased: false };
  if (minor === true || minor === false) p.is_minor = minor;
  f.people.push(p);
  return { facts: f, id };
}

/** People who can be chosen as nominee, holder or claimant: everyone except the person who died. */
export function livingPeople(facts) {
  return (facts?.people || []).filter((p) => !p.is_deceased);
}

/** Search leads that point at a known holding are counted once: the holding, not the lead. */
export function linkedLeadIds(facts) {
  const ids = new Set((facts?.assets || []).map((a) => a.id));
  return new Set((facts?.assets || []).filter((a) => a.linked_asset_id && ids.has(a.linked_asset_id)).map((a) => a.id));
}
