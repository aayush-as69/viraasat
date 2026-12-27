'use client';
// The signed-in account, read from the shared session. Refreshing the session also refreshes the CSRF token.
import { useCallback, useEffect, useState } from 'react';
import { useCase } from '@/lib/store';

export function useAccount() {
  const { session, refreshSession } = useCase();
  const [checked, setChecked] = useState(session !== null);
  useEffect(() => {
    if (session !== null) setChecked(true);
    else {
      const id = setTimeout(() => setChecked(true), 2500); // the session call failed or is slow: stop showing "loading"
      return () => clearTimeout(id);
    }
  }, [session]);
  const refresh = useCallback(() => refreshSession().catch(() => null), [refreshSession]);
  return { user: session?.user || null, loading: !checked, session, refresh };
}
