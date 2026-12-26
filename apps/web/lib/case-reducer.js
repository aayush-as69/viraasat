// Pure case state for the guest session. Kept in memory only unless the person turns on device saving.
// Tested in tests/unit/case-reducer.test.js.

export const SAMPLE_RELEASE = 'sample-banks-2026.1';
export const NAMED_RELEASE = 'in-banks-2026.0-draft';

export function initialState() {
  return {
    mode: 'sample',
    releaseId: SAMPLE_RELEASE,
    intake: { method: null, text: '', extraction: null, decisions: {}, assetEdits: [], peopleEdits: [], newAssets: [], guided: { answers: {}, step: 0 } },
    facts: null,
    factsHistory: [],
    plan: null,
    planStale: false,
    planHistory: [],
    statuses: {},
    claims: {},
    tasks: [],
    reminders: [],
    letters: [],
    workspace: null,
    save: 'memory',
    updatedAt: null,
  };
}

function touch(s) {
  return { ...s, updatedAt: new Date().toISOString() };
}

export function caseReducer(state, action) {
  switch (action.type) {
    case 'SET_MODE': {
      const releaseId = action.mode === 'sample' ? SAMPLE_RELEASE : NAMED_RELEASE;
      return touch({ ...state, mode: action.mode, releaseId, planStale: state.plan ? true : state.planStale });
    }
    case 'INTAKE': // patch the intake slice; answers survive language changes because language lives elsewhere
      return touch({ ...state, intake: { ...state.intake, ...action.patch } });
    case 'CONFIRM_FACTS': {
      const revision = (state.factsHistory.at(-1)?.revision || 0) + 1;
      const facts = { ...action.facts, revision };
      return touch({
        ...state,
        facts,
        factsHistory: [...state.factsHistory, { revision, facts, at: new Date().toISOString(), note: action.note || '' }],
        // A correction invalidates the current plan and anything computed from it.
        planStale: true,
      });
    }
    case 'PLAN_LOADED': {
      if (!state.facts || action.plan.facts_revision !== state.facts.revision) return state; // ignore an answer for old facts
      const keepHistory = state.planHistory.filter((p) => p.fingerprint !== action.plan.fingerprint);
      return touch({
        ...state,
        plan: action.plan,
        planStale: false,
        planHistory: [...keepHistory, { fingerprint: action.plan.fingerprint, revision: action.plan.facts_revision, plan: action.plan, at: new Date().toISOString() }].slice(-20),
      });
    }
    case 'SET_STATUS':
      return touch({ ...state, statuses: { ...state.statuses, [action.key]: { ...(state.statuses[action.key] || {}), ...action.status } } });
    case 'CLEAR_STATUS': {
      const statuses = { ...state.statuses };
      delete statuses[action.key];
      return touch({ ...state, statuses });
    }
    case 'CLAIM_EVENT': {
      const c = state.claims[action.assetId] || { stage: 'preparing', events: [] };
      const ev = { ...action.event, seq: c.events.length + 1, from: c.stage, recordedAt: new Date().toISOString() };
      return touch({ ...state, claims: { ...state.claims, [action.assetId]: { ...c, stage: action.event.to, events: [...c.events, ev] } } });
    }
    case 'CLAIM_PATCH': {
      const c = state.claims[action.assetId] || { stage: 'preparing', events: [] };
      return touch({ ...state, claims: { ...state.claims, [action.assetId]: { ...c, ...action.patch } } });
    }
    case 'SLICE': {
      const prev = state[action.slice];
      const next = typeof action.value === 'function' ? action.value(prev) : action.value;
      return touch({ ...state, [action.slice]: next });
    }
    case 'LOAD':
      return { ...initialState(), ...action.state };
    case 'RESET':
      return initialState();
    default:
      return state;
  }
}

/** The document status key used by the engine's checklist items: "<document_id>|<person or asset>". */
export function docKey(item) {
  return item.key;
}

export const HAVE_STATES = ['have_paper', 'attached', 'checked'];
