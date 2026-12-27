'use client';
// Data hooks for the home and claims screens. Every procedure comes from the API; nothing is decided here.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { evalBody, useCase } from '@/lib/store';
import { verifiedDeadlines } from './logic';

let transitionsCache = null;

/** GET /v1/claims/transitions, fetched once per tab. */
export function useTransitions() {
  const [data, setData] = useState(transitionsCache);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setError(null);
    api('/v1/claims/transitions')
      .then((d) => {
        transitionsCache = d;
        setData(d);
      })
      .catch(setError);
  }, []);
  useEffect(() => {
    if (!transitionsCache) load();
  }, [load]);
  return { transitions: data, error, retry: load };
}

/**
 * POST /v1/plans/gathering for the "What can I do today?" list. Sends the family's document statuses and only
 * institution-verified deadlines; family reminders are never sent as deadlines.
 */
export function useGathering() {
  const { state } = useCase();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const deadlines = useMemo(() => verifiedDeadlines(state.claims), [state.claims]);
  const key = state.plan ? `${state.plan.fingerprint}|${JSON.stringify(state.statuses)}|${JSON.stringify(deadlines)}` : null;

  const load = useCallback(() => {
    if (!state.facts || !state.plan) return;
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    api('/v1/plans/gathering', { method: 'POST', body: evalBody(state, { statuses: state.statuses, deadlines }) })
      .then((d) => id === seq.current && setData(d))
      .catch((e) => id === seq.current && setError(e))
      .finally(() => id === seq.current && setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, retry: load };
}

const releaseCache = new Map();

/** The active release's institution list, for choosing an institution in the asset form. */
export function useReleaseInstitutions(releaseId) {
  const [list, setList] = useState(() => releaseCache.get(releaseId) || null);
  useEffect(() => {
    if (!releaseId) return;
    if (releaseCache.has(releaseId)) {
      setList(releaseCache.get(releaseId));
      return;
    }
    let alive = true;
    api(`/v1/policies/releases/${encodeURIComponent(releaseId)}`)
      .then((r) => {
        const inst = r.institutions || [];
        releaseCache.set(releaseId, inst);
        if (alive) setList(inst);
      })
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [releaseId]);
  return list;
}

let categoriesCache;

/** GET /v1/categories if the API offers it (agent A may add it). Returns null when the route does not exist. */
export function useApiCategories() {
  const [cats, setCats] = useState(categoriesCache ?? null);
  useEffect(() => {
    if (categoriesCache !== undefined) return;
    api('/v1/categories')
      .then((d) => {
        categoriesCache = d;
        setCats(d);
      })
      .catch(() => {
        categoriesCache = null;
      });
  }, []);
  return cats;
}

/** Find the engine result and the confirmed asset for an asset id. */
export function useClaim(assetId) {
  const { state } = useCase();
  return useMemo(() => {
    const result = state.plan?.results?.find((r) => r.asset_id === assetId) || null;
    const lead = state.plan?.leads?.find((l) => l.asset_id === assetId) || null;
    const asset = state.facts?.assets?.find((a) => a.id === assetId) || null;
    return { result, lead, asset, claim: state.claims[assetId] || { stage: 'preparing', events: [] } };
  }, [state.plan, state.facts, state.claims, assetId]);
}
