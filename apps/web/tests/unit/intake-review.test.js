// Review page logic: highlighting the person's own words, decisions and the confirm body.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  segments, excerptRange, proposalKind, readiness, confirmBody, upsertAssetEdit, groupByAsset, decisionValid, reviewPeople, newPersonId,
} from '../../components/intake/review-logic.js';

const TEXT = 'Papa ka Kaveri Bank mein savings account tha aur Neelgiri Bank mein FD thi. Kaveri Bank mein mummy nominee hain. FD ka nahi pata.';
const EX = {
  people: [{ id: 'p_user', is_app_user: true }, { id: 'p_father', relation_to_user: 'father' }, { id: 'p_mother', relation_to_user: 'mother' }],
  deceased_id: 'p_father',
  assets: [{ id: 'a1' }, { id: 'a2' }],
  proposals: [
    { id: 'pr1', asset_id: 'a1', fact: 'nomination', kind: 'explicit', proposed: { state: 'present', value: { nominees: [{ person_id: 'p_mother' }] } },
      evidence: [{ start: 93, end: 98, text: 'mummy' }, { start: 99, end: 106, text: 'nominee' }] },
    { id: 'pr2', asset_id: 'a2', fact: 'nomination', kind: 'unknown_from_context', proposed: { state: 'unknown' }, evidence: [{ start: 119, end: 128, text: 'nahi pata' }] },
  ],
};

test('segments mark exactly the cited words and nothing else', () => {
  const segs = segments(TEXT, EX.proposals[0].evidence);
  assert.equal(segs.map((s) => s.text).join(''), TEXT);
  assert.deepEqual(segs.filter((s) => s.mark).map((s) => s.text), ['mummy nominee'.slice(0, 5), 'nominee']);
  // a span whose text does not match is ignored
  const bad = segments(TEXT, [{ start: 0, end: 4, text: 'Mama' }]);
  assert.equal(bad.filter((s) => s.mark).length, 0);
  // active spans are emphasised within the marks
  const act = segments(TEXT, [...EX.proposals[0].evidence, ...EX.proposals[1].evidence], EX.proposals[1].evidence);
  assert.deepEqual(act.filter((s) => s.active).map((s) => s.text), ['nahi pata']);
});

test('excerpt is the sentence around the words', () => {
  const [s, e] = excerptRange(TEXT, EX.proposals[0].evidence);
  assert.equal(TEXT.slice(s, e), 'Kaveri Bank mein mummy nominee hain.');
});

test('kinds: explicit, unknown, contradiction, estimate, lead', () => {
  assert.equal(proposalKind(EX.proposals[0]), 'explicit');
  assert.equal(proposalKind(EX.proposals[1]), 'unknown');
  assert.equal(proposalKind({ kind: 'contradiction', proposed: { state: 'conflicting', candidates: [] } }), 'contradiction');
  assert.equal(proposalKind({ kind: 'estimate', proposed: { state: 'present', estimate: true } }), 'estimate');
  assert.equal(proposalKind({ kind: 'lead', proposed: { state: 'present', value: 'unresolved' } }), 'lead');
});

test('nothing is ready until every proposal has a valid decision', () => {
  let r = readiness(EX, { decisions: {} });
  assert.equal(r.ready, false);
  assert.deepEqual(r.open, ['pr1', 'pr2']);
  r = readiness(EX, { decisions: { pr1: { action: 'accept' } } });
  assert.deepEqual(r.open, ['pr2']);
  r = readiness(EX, { decisions: { pr1: { action: 'accept' }, pr2: { action: 'reject' } } });
  assert.equal(r.ready, true);
  // removing an account rejects its proposals automatically
  r = readiness(EX, { decisions: { pr1: { action: 'accept' } }, assetEdits: [{ asset_id: 'a2', remove: true }] });
  assert.equal(r.ready, true);
  assert.equal(r.liveAssets, 1);
  // the person who died must be known
  r = readiness({ ...EX, deceased_id: null }, { decisions: { pr1: { action: 'accept' }, pr2: { action: 'accept' } } });
  assert.equal(r.missingDeceased, true);
  assert.equal(r.ready, false);
});

test('a contradiction must be resolved by choosing, not accepted', () => {
  const c = { id: 'pr9', kind: 'contradiction', proposed: { state: 'conflicting', candidates: [{ state: 'present', value: 'sole' }, { state: 'present', value: 'joint' }] } };
  assert.equal(decisionValid(c, { action: 'accept' }), false);
  assert.equal(decisionValid(c, { action: 'edit', value: { state: 'present', value: 'joint' } }), true);
  assert.equal(decisionValid(c, { action: 'edit', value: { state: 'conflicting' } }), false);
});

test('confirm body carries every decision, edits and the person who died', () => {
  let edits = upsertAssetEdit([], 'a1', { holding: { state: 'present', value: 'sole' } });
  edits = upsertAssetEdit(edits, 'a2', 'remove');
  const body = confirmBody(TEXT, EX, { decisions: { pr1: { action: 'edit', value: { state: 'absent' } } }, assetEdits: edits, deceasedId: 'p_father' }, 2);
  assert.deepEqual(body.decisions, { pr1: { action: 'edit', value: { state: 'absent' } }, pr2: { action: 'reject' } });
  assert.deepEqual(body.asset_edits, [{ asset_id: 'a1', set: { holding: { state: 'present', value: 'sole' } } }, { asset_id: 'a2', remove: true }]);
  assert.equal(body.deceased_id, 'p_father');
  assert.equal(body.revision, 2);
  // restoring an account keeps its earlier edits
  const restored = upsertAssetEdit(upsertAssetEdit(edits, 'a1', 'remove'), 'a1', 'restore');
  assert.deepEqual(restored.find((e) => e.asset_id === 'a1'), { asset_id: 'a1', set: { holding: { state: 'present', value: 'sole' } } });
});

test('grouping, people and new ids', () => {
  const { groups, orphans } = groupByAsset({ ...EX, proposals: [...EX.proposals, { id: 'x', asset_id: 'zz' }] });
  assert.equal(groups.get('a1').length, 1);
  assert.equal(orphans.length, 1);
  const ppl = reviewPeople(EX, [{ id: 'p_brother', relation_to_user: 'brother' }], 'p_mother');
  assert.equal(ppl.find((p) => p.id === 'p_mother').is_deceased, true);
  assert.equal(ppl.find((p) => p.id === 'p_father').is_deceased, false);
  assert.equal(newPersonId(ppl, 'brother'), 'p_brother_2');
});

test('the opening case fixture text is used verbatim by the sample page', () => {
  const fx = JSON.parse(readFileSync(new URL('../../../../fixtures/cases/opening-case.json', import.meta.url)));
  const src = readFileSync(new URL('../../app/sample/sample-text.js', import.meta.url), 'utf8');
  for (const lang of ['en', 'hi', 'hi-Latn']) assert.ok(src.includes(JSON.stringify(fx.sample_banks[lang])), lang);
});
