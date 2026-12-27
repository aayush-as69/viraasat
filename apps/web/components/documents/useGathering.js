'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { evalBody, useCase } from '@/lib/store';
import { setShared } from '@/lib/vault-client';

/**
 * The combined gathering list from the engine (POST /v1/plans/gathering). Progress totals come from the
 * engine; the screen never recomputes them. Re-fetches when facts, statuses or the release change.
 */
export function useGathering({ institutionId = null, assetIds = null, remember = true } = {}) {
  const { state, online } = useCase();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const assetKey = assetIds ? assetIds.join(',') : '';

  const load = useCallback(() => {
    if (!state.facts) return;
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    const extra = { statuses: state.statuses };
    if (institutionId) extra.institution_id = institutionId;
    if (assetKey) extra.asset_ids = assetKey.split(',');
    api('/v1/plans/gathering', { method: 'POST', body: evalBody(state, extra) })
      .then((res) => {
        if (id !== seq.current) return;
        setData({ ...res, fetchedAt: new Date().toISOString(), statusesUsed: state.statuses });
        if (remember && !institutionId && !assetKey) {
          setShared({
            snapshot: {
              gathering: res.gathering,
              fetchedAt: new Date().toISOString(),
              evaluatedOn: state.plan?.evaluated_on || null,
              policy: state.plan?.policy || null,
              titles: Object.fromEntries((state.plan?.results || []).map((r) => [r.asset_id, r.title])),
            },
          });
        }
      })
      .catch((e) => id === seq.current && setError(e))
      .finally(() => id === seq.current && setLoading(false));
    // state is read whole for evalBody; the dependencies below are what changes the answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.facts, state.statuses, state.releaseId, institutionId, assetKey, remember]);

  useEffect(() => {
    const h = setTimeout(load, 250);
    return () => clearTimeout(h);
  }, [load]);

  useEffect(() => {
    if (online && error?.code === 'lost_connection') load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  return { data, gathering: data?.gathering || null, today: data?.today || null, error, loading, reload: load };
}
