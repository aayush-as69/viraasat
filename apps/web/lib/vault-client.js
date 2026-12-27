'use client';
// Browser-side vault singleton and React hooks. The vault lives at module level so it stays unlocked
// across client-side navigation, and is dropped (locked) when the tab closes or reloads.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Vault } from './vault.js';
import { IdbAdapter } from './vault-idb.js';

let vault = null;
let initPromise = null;
let activityBound = false;

// Small client-only state shared between screens (never persisted unencrypted).
const shared = {
  pendingLink: null, // {key, name} — the checklist item a file is being added for
  snapshot: null, // {gathering, savedFor, evaluatedOn, policy} — latest checklist for offline reading
  lastSavedAt: null,
  saveError: null,
  unsavedWhileLocked: false,
};
const sharedListeners = new Set();
let sharedVersion = 0;

function emitShared() {
  sharedVersion += 1;
  for (const fn of sharedListeners) fn();
}

export function setShared(patch) {
  Object.assign(shared, patch);
  emitShared();
}

export function getShared() {
  return shared;
}

export function useShared() {
  useSyncExternalStore(
    (fn) => {
      sharedListeners.add(fn);
      return () => sharedListeners.delete(fn);
    },
    () => sharedVersion,
    () => 0,
  );
  return shared;
}

export function vaultSupported() {
  return typeof window !== 'undefined' && IdbAdapter.available() && Boolean(window.crypto?.subtle) && window.isSecureContext !== false;
}

export function getVault() {
  if (typeof window === 'undefined') return null;
  if (!vault) {
    vault = new Vault({ adapter: new IdbAdapter() });
    if (!activityBound) {
      activityBound = true;
      let last = 0;
      const onActivity = () => {
        const now = Date.now();
        if (now - last > 5000) {
          last = now;
          vault.touch();
        }
      };
      for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) window.addEventListener(ev, onActivity, { passive: true });
    }
  }
  return vault;
}

export function initVault() {
  const v = getVault();
  if (!v) return Promise.resolve('loading');
  if (!initPromise) {
    initPromise = v.init().catch((e) => {
      v.initError = e;
      v.ready = true;
      v.emit();
      return 'error';
    });
  }
  return initPromise;
}

const noop = () => () => {};

/** {vault, status: 'loading'|'unsupported'|'error'|'none'|'locked'|'unlocked', version} */
export function useVault() {
  const v = getVault();
  const version = useSyncExternalStore(v ? (fn) => v.subscribe(fn) : noop, () => (v ? v.version : 0), () => 0);
  useEffect(() => {
    if (v && vaultSupported()) initVault();
  }, [v]);
  // Until hydration ends, report "loading" exactly as the server render did.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  let status = 'loading';
  if (!mounted) status = 'loading';
  else if (!vaultSupported()) status = 'unsupported';
  else if (v?.initError) status = 'error';
  else if (v) status = v.status();
  return { vault: v, status, version };
}

/** Ask the browser not to clear this site's storage under pressure. Returns true/false/null (unknown). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* not available */
  }
  return null;
}

export async function storageEstimate() {
  try {
    if (navigator.storage?.estimate) return await navigator.storage.estimate();
  } catch {
    /* not available */
  }
  return null;
}

/** What goes into the saved copy of the case. The whole case state, minus nothing that is not already in memory. */
export function caseForSaving(state) {
  return { ...state, save: 'device' };
}

/** Read a File/Blob into a Uint8Array. */
export async function fileBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}
