'use client';
// Readable document names from the policy releases (public data). Cached for the tab.
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { documentName } from '@/lib/workspace';

let cache = null;
function loadReleases() {
  if (!cache) {
    cache = api('/v1/policies/releases')
      .then((r) => Promise.all(r.releases.map((s) => api(`/v1/policies/releases/${encodeURIComponent(s.release_id)}`).catch(() => null))))
      .then((list) => list.filter(Boolean))
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

export function useDocNames() {
  const { pick } = useI18n();
  const [releases, setReleases] = useState([]);
  useEffect(() => {
    let live = true;
    loadReleases().then((r) => live && setReleases(r));
    return () => {
      live = false;
    };
  }, []);
  return (docType) => documentName(docType, releases, pick);
}
