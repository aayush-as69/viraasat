'use client';
// Keeps the encrypted copy of the case on this device current while the vault is unlocked.
// It saves only when the person chose "save on this device"; otherwise it renders nothing.
import { useEffect, useRef } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { caseForSaving, getShared, setShared, useShared, useVault } from '@/lib/vault-client';
import { formatTime } from '@/lib/format';

export default function DeviceSaver({ quiet = false }) {
  const { t, locale } = useI18n();
  const { state } = useCase();
  const { vault, status } = useVault();
  const shared = useShared();
  const timer = useRef(null);
  const wanted = state.save === 'device' && Boolean(state.facts);

  useEffect(() => {
    if (!wanted) return undefined;
    if (status !== 'unlocked') {
      if (status === 'locked' && !getShared().unsavedWhileLocked) setShared({ unsavedWhileLocked: true });
      return undefined;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const at = await vault.saveCase(caseForSaving(state), getShared().snapshot);
        setShared({ lastSavedAt: at, saveError: null, unsavedWhileLocked: false });
      } catch (e) {
        setShared({ saveError: e?.code || 'save_failed' });
      }
    }, 600);
    return () => clearTimeout(timer.current);
  }, [wanted, status, state, vault]);

  if (!wanted || quiet) return null;
  if (status === 'locked') {
    return (
      <p className="notice warn small" role="status">
        {t('documents.device_locked')}
      </p>
    );
  }
  if (shared.saveError) {
    return (
      <p className="notice error small" role="alert">
        {t('documents.device_save_failed')}
      </p>
    );
  }
  if (shared.lastSavedAt) {
    return (
      <p className="small muted" role="status">
        {t('documents.device_saved_at', { time: formatTime(shared.lastSavedAt, locale) })}
      </p>
    );
  }
  return null;
}
