// Guided question flow: step order, Back/Next, editing one account, removal. Pure logic, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyAnswers, steps, nextStep, prevStep, setAnswer, addAsset, removeAsset, firstUnanswered, isKnownStep,
  assetQuestions, livingPeople, addPerson, personIdFor, readyToReview, progress,
} from '../../lib/guided-flow.js';

function answer(a, step, v) {
  return setAnswer(a, step, v);
}

test('a fresh flow starts with who died, then adding an account', () => {
  const a = emptyAnswers();
  assert.deepEqual(steps(a), ['deceased', 'add']);
  assert.equal(firstUnanswered(a), 'deceased');
  assert.equal(prevStep(a, 'deceased'), null);
  const b = answer(a, 'deceased', 'father');
  assert.equal(b.deceasedId, 'p_father');
  assert.equal(nextStep(b, 'deceased'), 'add');
  assert.equal(readyToReview(b), false);
});

test('a savings account asks only relevant questions, one at a time', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addAsset(a, 'savings'));
  assert.deepEqual(assetQuestions(a.assets[0]), ['kind', 'institution', 'holding', 'nomination', 'claimant', 'minor', 'amount']);
  a = answer(a, 'g1.holding', 'joint');
  assert.deepEqual(assetQuestions(a.assets[0]), ['kind', 'institution', 'holding', 'joint_holders', 'mandate', 'nomination', 'claimant', 'minor']);
  a = answer(a, 'g1.joint_holders', ['p_user']);
  assert.ok(assetQuestions(a.assets[0]).includes('survivors'));
  a = answer(a, 'g1.nomination', 'yes');
  assert.ok(assetQuestions(a.assets[0]).includes('nominees'));
  a = answer(a, 'g1.claimant', 'p_user');
  assert.ok(assetQuestions(a.assets[0]).includes('claimant_role'));
  // "I'm not sure" about the claimant skips the role question
  a = answer(a, 'g1.claimant', 'unsure');
  assert.ok(!assetQuestions(a.assets[0]).includes('claimant_role'));
});

test('deposits ask maturity and early closure; PF asks whether it is known to exist and skips holding', () => {
  let a = answer(emptyAnswers(), 'deceased', 'mother');
  ({ answers: a } = addAsset(a, 'fd'));
  ({ answers: a } = addAsset(a, 'pf'));
  assert.ok(assetQuestions(a.assets[0]).includes('maturity'));
  assert.ok(assetQuestions(a.assets[0]).includes('early_closure'));
  const pf = assetQuestions(a.assets[1]);
  assert.ok(pf.includes('exists'));
  assert.ok(!pf.includes('holding'));
  assert.ok(!pf.includes('amount'));
});

test('case-wide questions follow the account list; "which accounts" only when it matters', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addAsset(a, 'savings'));
  let list = steps(a);
  assert.deepEqual(list.slice(-5), ['accounts', 'will', 'representation', 'dispute', 'court']);
  a = answer(a, 'dispute', 'yes');
  assert.ok(!steps(a).includes('dispute_which'), 'one account: no need to ask which');
  ({ answers: a } = addAsset(a, 'fd'));
  assert.ok(steps(a).includes('dispute_which'));
  assert.equal(nextStep(a, 'court'), 'finish');
});

test('Next and Back walk the same list in both directions', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addAsset(a, 'savings'));
  const list = steps(a);
  for (let i = 1; i < list.length - 1; i++) {
    assert.equal(nextStep(a, list[i]), list[i + 1]);
    assert.equal(prevStep(a, list[i + 1]), list[i]);
  }
  assert.equal(prevStep(a, 'add'), 'accounts');
  assert.equal(progress(a, list[2]).index, 3);
});

test('editing one account returns to the list (or review) after its last question', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addAsset(a, 'savings'));
  ({ answers: a } = addAsset(a, 'fd'));
  const last = assetQuestions(a.assets[0]).at(-1);
  assert.equal(nextStep(a, `g1.${last}`, { returnTo: 'accounts' }), 'accounts');
  assert.equal(nextStep(a, 'g1.holding', { returnTo: 'accounts' }), 'g1.nomination');
  assert.equal(nextStep(a, 'will', { returnTo: 'finish' }), 'finish');
});

test('removing an account removes its steps and its dispute marks; unknown steps are detected', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addAsset(a, 'savings'));
  ({ answers: a } = addAsset(a, 'fd'));
  a = answer(a, 'dispute', 'yes');
  a = answer(a, 'dispute_which', ['g1', 'g2']);
  a = removeAsset(a, 'g1');
  assert.deepEqual(a.disputeAssets, ['g2']);
  assert.equal(isKnownStep(a, 'g1.holding'), false);
  assert.equal(isKnownStep(a, 'g2.holding'), true);
  assert.equal(isKnownStep(a, 'add'), true);
  // ids are not reused while the account exists, and a removed id can be used again safely
  const { id } = addAsset(a, 'rd');
  assert.equal(id, 'g1');
});

test('the person who died is never offered as a holder, nominee or claimant', () => {
  let a = answer(emptyAnswers(), 'deceased', 'father');
  ({ answers: a } = addPerson(a, 'mother', 'no'));
  const ids = livingPeople(a).map((p) => p.id);
  assert.deepEqual(ids, ['p_user', 'p_mother']);
  // changing who died to the mother reuses that person, and the father becomes a living person
  a = answer(a, 'deceased', 'mother');
  assert.equal(a.deceasedId, 'p_mother');
  assert.deepEqual(livingPeople(a).map((p) => p.id), ['p_user', 'p_father']);
  assert.equal(personIdFor(a, 'brother'), 'p_brother');
  ({ answers: a } = addPerson(a, 'brother'));
  assert.equal(personIdFor(a, 'brother'), 'p_brother_2');
});
