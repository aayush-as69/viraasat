'use client';
// Continue where you left off: the case saved (encrypted) on this device, or the family workspace.
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { useVault, vaultSupported } from '@/lib/vault-client';
import { UnlockForm } from '@/components/documents/VaultPanel';
import { formatTime } from '@/lib/format';

export default function ResumePage() {
  const { t, locale } = useI18n();
  const { dispatch } = useCase();
  const { vault, status } = useVault();
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const open = async () => {
    const saved = await vault.loadCase();
    if (!saved) return setMsg(t('resume.none_saved'));
    dispatch({ type: 'LOAD', state: { ...saved.state, planStale: true, save: 'device' } });
    router.push('/home');
  };
  return (
    <div className="narrow stack">
      <h1>{t('resume.title')}</h1>
      <section className="card stack">
        <h2 className="section-title">{t('resume.device_h')}</h2>
        {!vaultSupported() ? <p>{t('documents.vault.unsupported')}</p> : null}
        {status === 'none' ? <p>{t('resume.device_none')}</p> : null}
        {status === 'locked' ? <UnlockForm onUnlocked={open} /> : null}
        {status === 'unlocked' ? (
          <>
            <p className="small">{vault.index?.caseSavedAt ? t('resume.saved_at', { time: formatTime(vault.index.caseSavedAt, locale) }) : t('resume.none_saved')}</p>
            <button type="button" className="btn primary" onClick={open} disabled={!vault.index?.caseSavedAt}>
              {t('resume.open')}
            </button>
          </>
        ) : null}
        {msg ? <p role="status">{msg}</p> : null}
      </section>
      <section className="card stack">
        <h2 className="section-title">{t('resume.family_h')}</h2>
        <p className="small">{t('resume.family_body')}</p>
        <Link className="btn" href="/family">
          {t('resume.family_open')}
        </Link>
      </section>
      <p className="small muted">{t('resume.tab_note')}</p>
    </div>
  );
}
