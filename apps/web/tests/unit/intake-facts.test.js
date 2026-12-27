// Guided answers → confirmed facts input. The opening case, answered by questions instead of words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyAnswers, setAnswer, addAsset, addPerson } from '../../lib/guided-flow.js';
import { buildGuidedFacts } from '../../lib/facts-builder.js';

function openingCase() {
  let a = setAnswer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addPerson(a, 'mother', 'no'));
  ({ answers: a } = addPerson(a, 'brother', 'no'));
  ({ answers: a } = addAsset(a, 'savings'));
  a = setAnswer(a, 'g1.institution', { id: 'kaveri', name: 'Kaveri Gramin Bank (fictional)' });
  a = setAnswer(a, 'g1.holding', 'sole');
  a = setAnswer(a, 'g1.nomination', 'yes');
  a = setAnswer(a, 'g1.nominees', ['p_mother']);
  a = setAnswer(a, 'g1.claimant', 'p_mother');
  a = setAnswer(a, 'g1.claimant_role', 'nominee');
  a = setAnswer(a, 'g1.minor', 'no');
  ({ answers: a } = addAsset(a, 'fd'));
  a = setAnswer(a, 'g2.institution', { id: 'neelgiri', name: 'Neelgiri National Bank (fictional)' });
  a = setAnswer(a, 'g2.holding', 'unsure');
  a = setAnswer(a, 'g2.nomination', 'unsure');
  a = setAnswer(a, 'g2.claimant', 'unsure');
  a = setAnswer(a, 'g2.amount', { mode: 'range', min: '2 lakh', max: '3 lakh' });
  ({ answers: a } = addAsset(a, 'bank_unsure'));
  a = setAnswer(a, 'g3.institution', { id: 'saptarishi', name: 'Saptarishi Bank (fictional)' });
  a = setAnswer(a, 'g3.holding', 'joint');
  a = setAnswer(a, 'g3.joint_holders', ['p_mother']);
  a = setAnswer(a, 'g3.survivors', ['p_mother']);
  a = setAnswer(a, 'g3.mandate', 'unsure');
  // amount typed earlier stays in the answers but is not used for a joint account
  a = setAnswer(a, 'g3.amount', { mode: 'exact', exact: '1 lakh' });
  ({ answers: a } = addAsset(a, 'pf'));
  a = setAnswer(a, 'g4.exists', 'unsure');
  a = setAnswer(a, 'will', 'unsure');
  a = setAnswer(a, 'representation', 'unsure');
  a = setAnswer(a, 'dispute', 'no');
  a = setAnswer(a, 'court', 'no');
  return a;
}

test('the opening case: the nominee belongs only to the first account', () => {
  const f = buildGuidedFacts(openingCase());
  assert.equal(f.assets.length, 4);
  const [sav, fd, joint, pf] = f.assets;
  assert.deepEqual(sav.nomination, { state: 'present', value: { nominees: [{ person_id: 'p_mother' }] } });
  assert.deepEqual(sav.primary_claimant, { state: 'present', value: { person_id: 'p_mother', role: 'nominee' } });
  assert.equal(fd.nomination, undefined, 'FD nomination stays unknown (filled as unknown by the API)');
  assert.equal(joint.nomination, undefined);
  assert.deepEqual(joint.holding, { state: 'present', value: 'joint' });
  assert.deepEqual(joint.joint_holders, { state: 'present', value: ['p_mother'] });
  assert.deepEqual(joint.surviving_holders, { state: 'present', value: ['p_mother'] });
  assert.equal(joint.operating_mandate, undefined);
  assert.equal(joint.amount, undefined, 'amount is not asked or used for a joint account');
  assert.deepEqual(fd.amount, { state: 'present', value: { kind: 'range', min_paise: 20_000_000, max_paise: 30_000_000 }, estimate: true });
  assert.equal(pf.category, 'epf_pension');
  assert.equal(pf.product, 'employment_lead');
  assert.equal(pf.lead_status, 'unresolved', 'the PF lead stays unconfirmed');
  assert.deepEqual(sav.dispute, { state: 'absent' });
  assert.deepEqual(sav.will, { state: 'unknown' });
});

test('the user, the claimant and the person who died stay distinct', () => {
  const f = buildGuidedFacts(openingCase());
  const user = f.people.find((p) => p.is_app_user);
  const dead = f.people.filter((p) => p.is_deceased);
  assert.equal(user.id, 'p_user');
  assert.equal(dead.length, 1);
  assert.equal(dead[0].id, 'p_father');
  assert.notEqual(user.id, dead[0].id);
  assert.equal(f.people.find((p) => p.id === 'p_mother').is_minor, false);
  // Nothing in the facts carries a name, number or balance the person did not give
  const json = JSON.stringify(f);
  assert.ok(!/label":"[^"]/.test(json));
});

test('the person who died is dropped from nominee, holder and claimant answers', () => {
  let a = openingCase();
  a = setAnswer(a, 'g1.nominees', ['p_mother', 'p_father']);
  a = setAnswer(a, 'g3.joint_holders', ['p_father']);
  a = setAnswer(a, 'g2.claimant', 'p_father');
  const f = buildGuidedFacts(a);
  assert.deepEqual(f.assets[0].nomination.value.nominees, [{ person_id: 'p_mother' }]);
  assert.equal(f.assets[2].joint_holders, undefined);
  assert.equal(f.assets[1].primary_claimant, undefined);
});

test('multiple nominees and separate claimant roles per account', () => {
  let a = openingCase();
  a = setAnswer(a, 'g1.nominees', ['p_mother', 'p_brother']);
  a = setAnswer(a, 'g3.claimant', 'p_mother');
  a = setAnswer(a, 'g3.claimant_role', 'surviving_holder');
  const f = buildGuidedFacts(a);
  assert.equal(f.assets[0].nomination.value.nominees.length, 2);
  assert.equal(f.assets[0].primary_claimant.value.role, 'nominee');
  assert.equal(f.assets[2].primary_claimant.value.role, 'surviving_holder');
});

test('dispute and court hold apply only to the accounts chosen', () => {
  let a = openingCase();
  a = setAnswer(a, 'dispute', 'yes');
  a = setAnswer(a, 'dispute_which', ['g2']);
  a = setAnswer(a, 'court', 'unsure');
  const f = buildGuidedFacts(a);
  assert.deepEqual(f.assets[1].dispute, { state: 'present', value: true });
  assert.deepEqual(f.assets[0].dispute, { state: 'absent' }, 'a blocked account leaves others usable');
  assert.deepEqual(f.assets[0].court_restriction, { state: 'unknown' });
});

test('"no nominee" is recorded as absent; "not sure" is unknown; a bad amount stays unknown', () => {
  let a = openingCase();
  a = setAnswer(a, 'g2.nomination', 'no');
  a = setAnswer(a, 'g2.amount', { mode: 'exact', exact: 'below the limit' });
  a = setAnswer(a, 'g2.maturity', { state: 'known', date: '2027-03-31' });
  a = setAnswer(a, 'g2.early_closure', 'yes');
  const f = buildGuidedFacts(a);
  assert.deepEqual(f.assets[1].nomination, { state: 'absent' });
  assert.deepEqual(f.assets[1].amount, { state: 'unknown' });
  assert.deepEqual(f.assets[1].maturity_date, { state: 'present', value: '2027-03-31' });
  assert.deepEqual(f.assets[1].early_closure_requested, { state: 'present', value: true });
});
