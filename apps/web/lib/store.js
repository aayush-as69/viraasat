'use client';
// React context around the pure case reducer, plus plan evaluation through the API.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { api, startSession } from './api';
import { caseReducer, initialState } from './case-reducer';

const CaseContext = createContext(null);

export function CaseProvider({ children }) {
  const [state, dispatch] = useReducer(caseReducer, undefined, initialState);
  const [session, setSession] = useState(null);
  const [capabilities, setCapabilities] = useState(null);
  const [online, setOnline] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState(null);
  const inflight = useRef(0);

  useEffect(() => {
    startSession().then(setSession).catch(() => setSession(null));
    api('/v1/capabilities').then(setCapabilities).catch(() => setCapabilities(null));
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const refreshCapabilities = useCallback(() => api('/v1/capabilities').then(setCapabilities), []);
  const refreshSession = useCallback(() => startSession().then(setSession), []);

  // Re-evaluate whenever confirmed facts or the release change. The engine is the only author of procedures.
  useEffect(() => {
    if (!state.facts || !state.planStale) return;
    const id = ++inflight.current;
    setEvaluating(true);
    setEvalError(null);
    api('/v1/plans/evaluate', { method: 'POST', body: { facts: state.facts, release_id: state.releaseId, source: state.intake.method === 'description' ? 'description' : 'guided' } })
      .then((plan) => {
        if (id === inflight.current) dispatch({ type: 'PLAN_LOADED', plan });
      })
      .catch((e) => id === inflight.current && setEvalError(e))
      .finally(() => id === inflight.current && setEvaluating(false));
  }, [state.facts, state.planStale, state.releaseId, state.intake.method]);

  const value = useMemo(
    () => ({ state, dispatch, session, capabilities, online, evaluating, evalError, refreshCapabilities, refreshSession }),
    [state, session, capabilities, online, evaluating, evalError, refreshCapabilities, refreshSession],
  );
  return <CaseContext.Provider value={value}>{children}</CaseContext.Provider>;
}

export function useCase() {
  const v = useContext(CaseContext);
  if (!v) throw new Error('useCase outside CaseProvider');
  return v;
}

/** Body fields for endpoints that re-evaluate from facts (gathering, print, letters, assistant). */
export function evalBody(state, extra = {}) {
  return { facts: state.facts, release_id: state.releaseId, ...extra };
}
