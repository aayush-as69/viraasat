// Pure helpers that turn the person's answers into confirmed-facts input for the API.
// No React, no network. Tested in tests/unit/intake-facts.test.js and intake-money.test.js.
//
// The API (POST /v1/facts/validate) is the final validator. These helpers never invent a value:
// anything the person did not answer, or answered "I'm not sure", becomes { state: 'unknown' }.

import { kindOf, isHoldable, isNominable, isMandatable, needsExists, amountRelevant, isDeposit } from './guided-flow.js';

// ---------------------------------------------------------------- money (integer paise)

const DEVANAGARI = '०१२३४५६७८९';
const UNITS = [
  // longest first so "lakhs" wins over "lakh" and "crores" over "cr"
  ['crores', 10_000_000n], ['crore', 10_000_000n], ['करोड़', 10_000_000n], ['करोड', 10_000_000n], ['cr', 10_000_000n],
  ['lakhs', 100_000n], ['lakh', 100_000n], ['lacs', 100_000n], ['lac', 100_000n], ['लाख', 100_000n],
  ['thousand', 1_000n], ['hazaar', 1_000n], ['hazar', 1_000n], ['हज़ार', 1_000n], ['हजार', 1_000n], ['k', 1_000n],
];
const ESTIMATE_WORDS = ['around', 'about', 'approx', 'approximately', 'roughly', 'nearly', 'lagbhag', 'kareeb', 'karib', 'लगभग', 'करीब', 'क़रीब', '~'];
// Words that describe a bound or a comparison. We never turn these into a number; the person uses the range fields.
const BOUND_WORDS = ['below', 'under', 'less', 'above', 'over', 'more', 'upto', 'up to', 'within', 'limit', 'kam', 'zyada', 'jyada', 'se upar', 'तक', 'कम', 'ज़्यादा', 'ज्यादा', 'ऊपर', 'सीमा', '<', '>'];

export function toAsciiDigits(s) {
  return String(s).replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d)));
}

/**
 * Parse one amount typed in rupees, such as "5 lakh", "₹1,50,000", "2.5 crore", "५ लाख", "50 hazaar".
 * Returns { ok: true, paise, estimate } or { ok: false, error } where error is one of
 * 'empty', 'bound' (a comparison such as "below the limit"), 'invalid', 'fraction' (finer than one paisa).
 */
export function parseRupees(input) {
  if (input === null || input === undefined) return { ok: false, error: 'empty' };
  let s = toAsciiDigits(String(input)).toLowerCase().trim();
  if (!s) return { ok: false, error: 'empty' };
  if (BOUND_WORDS.some((w) => s.includes(w))) return { ok: false, error: 'bound' };
  let estimate = false;
  for (const w of ESTIMATE_WORDS) {
    if (s.includes(w)) {
      estimate = true;
      s = s.split(w).join(' ');
    }
  }
  s = s.replace(/₹|rs\.?|inr|rupees?|rupaye|रुपये|रुपए|रु\.?/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.startsWith('-')) return { ok: false, error: 'invalid' };
  let unit = 1n;
  for (const [word, mult] of UNITS) {
    if (s.endsWith(word)) {
      const before = s.slice(0, -word.length);
      // "k" must follow a digit directly or after a space; never part of a word
      if (word === 'k' && !/[0-9]\s?$/.test(before)) continue;
      unit = mult;
      s = before.trim();
      break;
    }
  }
  // Indian grouping (1,50,000) and western grouping (150,000) are both accepted; commas carry no value.
  if (!/^[0-9][0-9,]*(\.[0-9]+)?$/.test(s)) return { ok: false, error: 'invalid' };
  const [intPart, fracPart = ''] = s.replace(/,/g, '').split('.');
  const scale = 10n ** BigInt(fracPart.length);
  const numerator = (BigInt(intPart) * scale + BigInt(fracPart || '0')) * unit * 100n;
  if (numerator % scale !== 0n) return { ok: false, error: 'fraction' };
  const paise = numerator / scale;
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) return { ok: false, error: 'invalid' };
  return { ok: true, paise: Number(paise), estimate };
}

/**
 * Turn the amount answer { mode: 'exact'|'range'|'unsure', exact, min, max, estimate } into a fact.
 * Returns { fact, error } — fact is always valid; error explains why an input could not be used.
 */
export function amountFact(answer) {
  if (!answer || answer.mode === 'unsure' || !answer.mode) return { fact: { state: 'unknown' }, error: null };
  if (answer.mode === 'exact') {
    const r = parseRupees(answer.exact);
    if (!r.ok) return { fact: { state: 'unknown' }, error: r.error };
    const f = { state: 'present', value: { kind: 'exact', paise: r.paise } };
    if (answer.estimate || r.estimate) f.estimate = true;
    return { fact: f, error: null };
  }
  if (answer.mode === 'range') {
    const lo = String(answer.min ?? '').trim() ? parseRupees(answer.min) : null;
    const hi = String(answer.max ?? '').trim() ? parseRupees(answer.max) : null;
    if (!lo && !hi) return { fact: { state: 'unknown' }, error: 'empty' };
    if (lo && !lo.ok) return { fact: { state: 'unknown' }, error: lo.error };
    if (hi && !hi.ok) return { fact: { state: 'unknown' }, error: hi.error };
    if (lo && hi && lo.paise > hi.paise) return { fact: { state: 'unknown' }, error: 'order' };
    // An open bound stays open (null). A range is an estimate by nature.
    return {
      fact: { state: 'present', value: { kind: 'range', min_paise: lo ? lo.paise : null, max_paise: hi ? hi.paise : null }, estimate: true },
      error: null,
    };
  }
  return { fact: { state: 'unknown' }, error: 'invalid' };
}

/** "₹1,50,000" with Indian digit grouping; paise shown only when present. */
export function formatPaise(paise) {
  if (paise === null || paise === undefined) return '';
  const p = BigInt(paise);
  const rupees = p / 100n;
  const rem = p % 100n;
  const digits = rupees.toString();
  let grouped = digits;
  if (digits.length > 3) {
    const last3 = digits.slice(-3);
    let rest = digits.slice(0, -3);
    const parts = [];
    while (rest.length > 2) {
      parts.unshift(rest.slice(-2));
      rest = rest.slice(0, -2);
    }
    if (rest) parts.unshift(rest);
    grouped = `${parts.join(',')},${last3}`;
  }
  return `₹${grouped}${rem ? '.' + rem.toString().padStart(2, '0') : ''}`;
}

/** Short reading in lakh/crore, e.g. { n: '2.5', unit: 'lakh' }, or null below one lakh. Exact, no rounding beyond 2 places shown. */
export function lakhCrore(paise) {
  if (paise === null || paise === undefined) return null;
  const rupees = BigInt(paise) / 100n;
  const fmt = (div) => {
    const whole = rupees / div;
    const frac = rupees % div;
    if (frac === 0n) return whole.toString();
    // up to two decimals, trailing zeros removed; mark "about" if truncated
    const hundredths = (frac * 100n) / div;
    const exact = (frac * 100n) % div === 0n;
    const s = `${whole}.${hundredths.toString().padStart(2, '0')}`.replace(/0+$/, '').replace(/\.$/, '');
    return exact ? s : `~${s}`;
  };
  if (rupees >= 10_000_000n) return { n: fmt(10_000_000n), unit: 'crore' };
  if (rupees >= 100_000n) return { n: fmt(100_000n), unit: 'lakh' };
  return null;
}

// ---------------------------------------------------------------- guided answers → facts

const yesNo = (v) => (v === 'yes' ? { state: 'present', value: true } : v === 'no' ? { state: 'absent' } : { state: 'unknown' });

function peopleList(ids, valid) {
  if (!Array.isArray(ids)) return null;
  const out = [];
  for (const id of ids) if (valid.has(id) && !out.includes(id)) out.push(id);
  return out;
}

export function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// A parent, spouse or grandparent of the person using the app is an adult; no one else is assumed to be.
const ADULT_RELATIONS = new Set(['father', 'mother', 'spouse', 'grandparent']);

/** People known to the guided flow, with the person using the app first. */
export function guidedPeople(answers) {
  const people = [{ id: 'p_user', relation_to_user: 'self', is_app_user: true, is_deceased: false }];
  for (const p of answers.people || []) {
    const out = { id: p.id, relation_to_user: p.relation || 'other', is_app_user: false, is_deceased: p.id === answers.deceasedId };
    if (p.minor === 'yes') out.is_minor = true;
    else if (p.minor === 'no' || ADULT_RELATIONS.has(p.relation)) out.is_minor = false;
    people.push(out);
  }
  return people;
}

/** Build the facts body for POST /v1/facts/validate from guided answers. Only relevant answers are used. */
export function buildGuidedFacts(answers) {
  const people = guidedPeople(answers);
  const dead = answers.deceasedId;
  // Living people who can hold, be nominated or claim. The deceased is never one of them.
  const living = new Set(people.filter((p) => p.id !== dead).map((p) => p.id));
  const assets = [];
  for (const a of answers.assets || []) {
    const k = kindOf(a.kind);
    if (!k) continue;
    const inst = a.institution && a.institution.id ? a.institution : { id: 'unknown', name: '' };
    let product = k.product;
    let lead = 'known';
    if (needsExists(k)) lead = a.exists === 'yes' ? 'confirmed' : 'unresolved';
    if (k.id === 'pf' && lead === 'unresolved') product = 'employment_lead';
    const f = {
      id: a.id,
      category: k.category,
      product,
      institution: { id: String(inst.id || 'unknown'), name: String(inst.name || '').slice(0, 120) },
      label: '',
      lead_status: lead,
    };
    // Holding and joint terms
    if (isHoldable(k) && (a.holding === 'sole' || a.holding === 'joint')) {
      f.holding = { state: 'present', value: a.holding };
      if (a.holding === 'joint') {
        const jh = peopleList(a.jointHolders, living);
        if (jh && jh.length) {
          f.joint_holders = { state: 'present', value: jh };
          if (a.survivors === 'none') f.surviving_holders = { state: 'absent' };
          else {
            const sv = peopleList(a.survivors, new Set(jh));
            if (sv && sv.length) f.surviving_holders = { state: 'present', value: sv };
          }
        }
        if (isMandatable(k) && a.mandate && a.mandate !== 'unsure') f.operating_mandate = { state: 'present', value: a.mandate };
      }
    }
    // Nomination (multiple nominees allowed)
    if (isNominable(k)) {
      if (a.nomination === 'no') f.nomination = { state: 'absent' };
      if (a.nomination === 'yes') {
        const nom = peopleList(a.nominees, living);
        if (nom && nom.length) f.nomination = { state: 'present', value: { nominees: nom.map((person_id) => ({ person_id })) } };
      }
    }
    // Claimant role for this asset only. Never inferred from kinship.
    if (a.claimant && a.claimant !== 'unsure' && living.has(a.claimant)) {
      const v = { person_id: a.claimant };
      if (a.claimantRole && a.claimantRole !== 'unsure') v.role = a.claimantRole;
      f.primary_claimant = { state: 'present', value: v };
    }
    f.minor_involved = yesNo(a.minor);
    // Case-wide answers, applied per asset
    f.will = yesNo(answers.will);
    if (answers.representation === 'none') f.representation = { state: 'absent' };
    else if (answers.representation && answers.representation !== 'unsure') f.representation = { state: 'present', value: answers.representation };
    f.dispute = affects(answers.dispute, answers.disputeAssets, a.id, answers.assets.length);
    f.court_restriction = affects(answers.court, answers.courtAssets, a.id, answers.assets.length);
    if (isDeposit(k)) {
      if (a.maturity && a.maturity.state === 'known' && isValidDate(a.maturity.date)) f.maturity_date = { state: 'present', value: a.maturity.date };
      f.early_closure_requested = yesNo(a.earlyClosure);
    }
    if (amountRelevant(a, k)) {
      const { fact } = amountFact(a.amount);
      f.amount = fact;
    }
    assets.push(f);
  }
  // "No one involved is under 18" for an account settles it for the people named on that account.
  for (const a of answers.assets || []) {
    if (a.minor !== 'no') continue;
    const named = [...(Array.isArray(a.nominees) ? a.nominees : []), ...(Array.isArray(a.jointHolders) ? a.jointHolders : []), a.claimant];
    for (const p of people) if (named.includes(p.id) && p.is_minor === undefined && !p.is_app_user) p.is_minor = false;
  }
  return { jurisdiction: 'IN', intake_source: 'guided', people, assets };
}

function affects(answer, chosen, assetId, assetCount) {
  if (answer === 'no') return { state: 'absent' };
  if (answer !== 'yes') return { state: 'unknown' };
  if (assetCount <= 1) return { state: 'present', value: true };
  if (!Array.isArray(chosen)) return { state: 'unknown' };
  return chosen.includes(assetId) ? { state: 'present', value: true } : { state: 'absent' };
}
