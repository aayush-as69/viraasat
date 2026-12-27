// Unit tests for the pure case reducer (lib/case-reducer.js). Owner: J.
// Run: cd apps/web && npm test   (node --test tests/unit/)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { importApp } from './core-support.mjs';

const { caseReducer, initialState, SAMPLE_RELEASE, NAMED_RELEASE, HAVE_STATES, docKey } = await importApp('lib/case-reducer.js');

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

/** Apply actions in order, freezing every intermediate state so any mutation throws. */
function run(actions, start = initialState()) {
  return actions.reduce((s, a) => caseReducer(deepFreeze(s), a), start);
}

const facts = (extra = {}) => ({ schema: 'facts/1', assets: [{ id: 'a1' }], people: [], ...extra });
const plan = (revision, fingerprint = `fp-${revision}`) => ({ facts_revision: revision, fingerprint, results: [] });

describe('initial state', () => {
  test('starts in sample mode, in memory, with nothing confirmed', () => {
    const s = initialState();
    assert.equal(s.mode, 'sample');
    assert.equal(s.releaseId, SAMPLE_RELEASE);
    assert.equal(s.save, 'memory');
    assert.equal(s.facts, null);
    assert.equal(s.plan, null);
    assert.equal(s.planStale, false);
    assert.deepEqual(s.factsHistory, []);
    assert.deepEqual(s.claims, {});
  });

  test('returns a fresh object each time (no shared mutable state between sessions)', () => {
    const a = initialState();
    const b = initialState();
    assert.notEqual(a, b);
    assert.notEqual(a.intake, b.intake);
    assert.notEqual(a.claims, b.claims);
  });

  test('unknown actions return the same state object', () => {
    const s = deepFreeze(initialState());
    assert.equal(caseReducer(s, { type: 'NOPE' }), s);
  });
});

describe('CONFIRM_FACTS revision numbering', () => {
  test('first confirmation is revision 1 and later ones count up', () => {
    const s1 = run([{ type: 'CONFIRM_FACTS', facts: facts() }]);
    assert.equal(s1.facts.revision, 1);
    const s3 = run([{ type: 'CONFIRM_FACTS', facts: facts(), note: 'second' }, { type: 'CONFIRM_FACTS', facts: facts(), note: 'third' }], s1);
    assert.equal(s3.facts.revision, 3);
    assert.deepEqual(
      s3.factsHistory.map((h) => h.revision),
      [1, 2, 3],
    );
    assert.deepEqual(
      s3.factsHistory.map((h) => h.note),
      ['', 'second', 'third'],
    );
  });

  test('revision ignores any revision supplied by the caller', () => {
    const s = run([{ type: 'CONFIRM_FACTS', facts: facts({ revision: 99 }) }]);
    assert.equal(s.facts.revision, 1);
  });

  test('history keeps every earlier revision unchanged (never silently overwritten)', () => {
    const s = run([
      { type: 'CONFIRM_FACTS', facts: facts({ marker: 'first' }) },
      { type: 'CONFIRM_FACTS', facts: facts({ marker: 'second' }) },
    ]);
    assert.equal(s.factsHistory[0].facts.marker, 'first');
    assert.equal(s.factsHistory[0].facts.revision, 1);
    assert.equal(s.facts.marker, 'second');
    assert.ok(s.factsHistory.every((h) => typeof h.at === 'string' && !Number.isNaN(Date.parse(h.at))));
  });

  test('does not mutate the facts object passed in', () => {
    const input = deepFreeze(facts());
    const s = run([{ type: 'CONFIRM_FACTS', facts: input }]);
    assert.equal(input.revision, undefined);
    assert.notEqual(s.facts, input);
  });
});

describe('plan staleness', () => {
  test('a loaded plan for the current revision is fresh', () => {
    const s = run([{ type: 'CONFIRM_FACTS', facts: facts() }, { type: 'PLAN_LOADED', plan: plan(1) }]);
    assert.equal(s.planStale, false);
    assert.equal(s.plan.fingerprint, 'fp-1');
  });

  test('a correction marks the plan stale but keeps it visible until a new plan arrives', () => {
    const s = run([{ type: 'CONFIRM_FACTS', facts: facts() }, { type: 'PLAN_LOADED', plan: plan(1) }, { type: 'CONFIRM_FACTS', facts: facts({ corrected: true }) }]);
    assert.equal(s.planStale, true);
    assert.equal(s.plan.fingerprint, 'fp-1', 'the old plan is not silently replaced');
    assert.equal(s.facts.revision, 2);
  });

  test('a plan for the corrected revision clears staleness', () => {
    const s = run([
      { type: 'CONFIRM_FACTS', facts: facts() },
      { type: 'PLAN_LOADED', plan: plan(1) },
      { type: 'CONFIRM_FACTS', facts: facts() },
      { type: 'PLAN_LOADED', plan: plan(2) },
    ]);
    assert.equal(s.planStale, false);
    assert.equal(s.plan.facts_revision, 2);
  });

  test('switching mode with a plan loaded marks it stale and changes the release', () => {
    const s = run([{ type: 'CONFIRM_FACTS', facts: facts() }, { type: 'PLAN_LOADED', plan: plan(1) }, { type: 'SET_MODE', mode: 'named' }]);
    assert.equal(s.releaseId, NAMED_RELEASE);
    assert.equal(s.planStale, true);
    const back = run([{ type: 'SET_MODE', mode: 'sample' }], s);
    assert.equal(back.releaseId, SAMPLE_RELEASE);
  });

  test('switching mode before any plan does not invent staleness', () => {
    const s = run([{ type: 'SET_MODE', mode: 'named' }]);
    assert.equal(s.planStale, false);
    assert.equal(s.releaseId, NAMED_RELEASE);
  });
});

describe('PLAN_LOADED guards', () => {
  test('an answer computed for older facts is ignored (same state object returned)', () => {
    const before = deepFreeze(run([{ type: 'CONFIRM_FACTS', facts: facts() }, { type: 'CONFIRM_FACTS', facts: facts() }]));
    const after = caseReducer(before, { type: 'PLAN_LOADED', plan: plan(1) });
    assert.equal(after, before);
    assert.equal(after.plan, null);
    assert.equal(after.planStale, true);
  });

  test('a plan for a future revision is ignored too', () => {
    const before = deepFreeze(run([{ type: 'CONFIRM_FACTS', facts: facts() }]));
    assert.equal(caseReducer(before, { type: 'PLAN_LOADED', plan: plan(5) }), before);
  });

  test('a plan arriving before any facts is ignored', () => {
    const before = deepFreeze(initialState());
    assert.equal(caseReducer(before, { type: 'PLAN_LOADED', plan: plan(1) }), before);
  });

  test('plan history de-duplicates by fingerprint and keeps at most 20 entries', () => {
    let s = run([{ type: 'CONFIRM_FACTS', facts: facts() }]);
    s = run([{ type: 'PLAN_LOADED', plan: plan(1, 'same') }, { type: 'PLAN_LOADED', plan: plan(1, 'same') }], s);
    assert.equal(s.planHistory.length, 1);
    for (let i = 0; i < 25; i += 1) s = run([{ type: 'PLAN_LOADED', plan: plan(1, `fp-${i}`) }], s);
    assert.equal(s.planHistory.length, 20);
    assert.equal(s.planHistory.at(-1).fingerprint, 'fp-24');
    assert.ok(!s.planHistory.some((p) => p.fingerprint === 'same'), 'oldest entries roll off first');
  });
});

describe('RESET and LOAD', () => {
  test('reset clears facts, plan, statuses, claims and history', () => {
    const busy = run([
      { type: 'CONFIRM_FACTS', facts: facts() },
      { type: 'PLAN_LOADED', plan: plan(1) },
      { type: 'SET_STATUS', key: 'death-certificate|p_dad', status: { state: 'have_paper' } },
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'submitted', date: '2026-12-20' } },
      { type: 'SLICE', slice: 'tasks', value: [{ id: 't1' }] },
    ]);
    const s = caseReducer(deepFreeze(busy), { type: 'RESET' });
    const fresh = initialState();
    const { updatedAt: _a, ...rest } = s;
    const { updatedAt: _b, ...freshRest } = fresh;
    assert.deepEqual(rest, freshRest);
  });

  test('LOAD fills any missing slice from the initial state', () => {
    const s = caseReducer(initialState(), { type: 'LOAD', state: { mode: 'named', facts: facts({ revision: 4 }) } });
    assert.equal(s.mode, 'named');
    assert.equal(s.facts.revision, 4);
    assert.deepEqual(s.claims, {});
    assert.deepEqual(s.intake.guided, { answers: {}, step: 0 });
  });

  test('after LOAD the next confirmation continues from the loaded history', () => {
    const loaded = caseReducer(initialState(), {
      type: 'LOAD',
      state: { facts: facts({ revision: 2 }), factsHistory: [{ revision: 1 }, { revision: 2 }] },
    });
    const s = caseReducer(deepFreeze(loaded), { type: 'CONFIRM_FACTS', facts: facts() });
    assert.equal(s.facts.revision, 3);
  });
});

describe('CLAIM_EVENT history', () => {
  test('starts in preparing and records from/to for each step in order', () => {
    const s = run([
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'ready_for_review', reporter: 'user' } },
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'submitted', date: '2026-12-20' } },
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'more_information_requested' } },
    ]);
    const c = s.claims.a1;
    assert.equal(c.stage, 'more_information_requested');
    assert.deepEqual(
      c.events.map((e) => [e.seq, e.from, e.to]),
      [
        [1, 'preparing', 'ready_for_review'],
        [2, 'ready_for_review', 'submitted'],
        [3, 'submitted', 'more_information_requested'],
      ],
    );
    assert.equal(c.events[1].date, '2026-12-20');
    assert.ok(c.events.every((e) => !Number.isNaN(Date.parse(e.recordedAt))));
  });

  test('history is append-only: earlier events are untouched by later ones', () => {
    const s1 = run([{ type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'submitted' } }]);
    const first = s1.claims.a1.events[0];
    const s2 = run([{ type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'acknowledged' } }], s1);
    assert.equal(s2.claims.a1.events[0], first);
    assert.equal(s1.claims.a1.events.length, 1, 'the previous state is not mutated');
  });

  test('claims are independent per asset', () => {
    const s = run([
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'submitted' } },
      { type: 'CLAIM_EVENT', assetId: 'a2', event: { to: 'ready_for_review' } },
    ]);
    assert.equal(s.claims.a1.stage, 'submitted');
    assert.equal(s.claims.a2.stage, 'ready_for_review');
    assert.equal(s.claims.a2.events[0].seq, 1);
  });

  test('CLAIM_PATCH changes details without adding an event', () => {
    const s = run([
      { type: 'CLAIM_EVENT', assetId: 'a1', event: { to: 'submitted' } },
      { type: 'CLAIM_PATCH', assetId: 'a1', patch: { responsible: 'brother', notes: 'call branch' } },
    ]);
    assert.equal(s.claims.a1.events.length, 1);
    assert.equal(s.claims.a1.stage, 'submitted');
    assert.equal(s.claims.a1.responsible, 'brother');
  });
});

describe('statuses, slices and intake', () => {
  test('SET_STATUS merges and CLEAR_STATUS removes one key only', () => {
    const s = run([
      { type: 'SET_STATUS', key: 'k1', status: { state: 'have_paper' } },
      { type: 'SET_STATUS', key: 'k1', status: { note: 'copy' } },
      { type: 'SET_STATUS', key: 'k2', status: { state: 'missing' } },
      { type: 'CLEAR_STATUS', key: 'k2' },
    ]);
    assert.deepEqual(s.statuses, { k1: { state: 'have_paper', note: 'copy' } });
  });

  test('SLICE accepts a value or an updater function', () => {
    const s = run([
      { type: 'SLICE', slice: 'reminders', value: [{ id: 'r1' }] },
      { type: 'SLICE', slice: 'reminders', value: (prev) => [...prev, { id: 'r2' }] },
    ]);
    assert.deepEqual(
      s.reminders.map((r) => r.id),
      ['r1', 'r2'],
    );
  });

  test('INTAKE patches the intake slice and keeps other intake fields', () => {
    const s = run([
      { type: 'INTAKE', patch: { text: 'Papa ka SBI mein savings account tha' } },
      { type: 'INTAKE', patch: { method: 'describe' } },
    ]);
    assert.equal(s.intake.text, 'Papa ka SBI mein savings account tha');
    assert.equal(s.intake.method, 'describe');
    assert.deepEqual(s.intake.guided, { answers: {}, step: 0 });
  });

  test('every change stamps updatedAt', () => {
    const s = run([{ type: 'SET_STATUS', key: 'k', status: {} }]);
    assert.ok(!Number.isNaN(Date.parse(s.updatedAt)));
  });

  test('document helpers', () => {
    assert.equal(docKey({ key: 'death-certificate|p_dad' }), 'death-certificate|p_dad');
    assert.ok(HAVE_STATES.includes('have_paper') && !HAVE_STATES.includes('missing'));
  });
});
