'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { closeAccount, logout } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import AuthForms from './AuthForms';
import ConfirmDialog from './ConfirmDialog';
import { useAccount } from './useAccount';

export default function AccountPanel() {
  const { t } = useI18n();
  const router = useRouter();
  const { dispatch, state } = useCase();
  const { user, loading, refresh } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [message, setMessage] = useState('');

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      await logout();
      // A saved workspace belongs to the account; the tab forgets it on sign out.
      if (state.save === 'workspace') dispatch({ type: 'SLICE', slice: 'save', value: 'memory' });
      dispatch({ type: 'SLICE', slice: 'workspace', value: null });
      await refresh();
      setMessage(t('family.account.signed_out'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function doClose() {
    setBusy(true);
    setError(null);
    try {
      const r = await closeAccount();
      dispatch({ type: 'SLICE', slice: 'workspace', value: null });
      if (state.save === 'workspace') dispatch({ type: 'SLICE', slice: 'save', value: 'memory' });
      setConfirmClose(false);
      await refresh();
      setMessage(t('family.account.closed', { n: r.workspaces_deleted }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow stack">
      <h1>{t('family.account.title')}</h1>
      <p className="muted">{t('family.account.lead')}</p>
      <div role="status" aria-live="polite">
        {message ? <p className="notice">{message}</p> : null}
      </div>
      <ErrorNotice error={error} />
      {loading ? (
        <Loading />
      ) : user ? (
        <>
          <div className="card stack">
            <p style={{ margin: 0 }}>
              {t('family.account.signed_in_as')} <strong>{user.display_name || t('family.account.no_name')}</strong>
            </p>
            {user.is_policy_editor || user.is_policy_reviewer ? (
              <p className="small" style={{ margin: 0 }}>
                <Link href="/review-console">{t('family.account.review_console')}</Link>
              </p>
            ) : null}
            <div className="row">
              <Link className="btn primary" href="/family">
                {t('family.account.open_family')}
              </Link>
              <Link className="btn" href="/save">
                {t('family.account.save_case')}
              </Link>
              <button type="button" className="btn" onClick={signOut} disabled={busy}>
                {t('family.account.signout')}
              </button>
            </div>
          </div>
          <section className="card stack" aria-labelledby="close-h">
            <h2 id="close-h">{t('family.account.close_title')}</h2>
            <p style={{ margin: 0 }}>{t('family.account.close_body')}</p>
            <div>
              <button type="button" className="btn danger" onClick={() => setConfirmClose(true)}>
                {t('family.account.close_button')}
              </button>
            </div>
          </section>
          <ConfirmDialog
            open={confirmClose}
            title={t('family.account.close_confirm_title')}
            danger
            busy={busy}
            confirmLabel={t('family.account.close_confirm')}
            onCancel={() => setConfirmClose(false)}
            onConfirm={doClose}
            requireAck
            ackLabel={t('family.account.close_ack')}
          >
            <ul>
              <li>{t('family.account.close_li1')}</li>
              <li>{t('family.account.close_li2')}</li>
              <li>{t('family.account.close_li3')}</li>
              <li>{t('family.account.close_li4')}</li>
            </ul>
          </ConfirmDialog>
        </>
      ) : (
        <AuthForms
          onDone={async () => {
            await refresh();
            setMessage(t('family.account.welcome'));
            router.refresh();
          }}
        />
      )}
      <p className="small muted">
        <Link href="/privacy">{t('family.account.privacy_link')}</Link> · <Link href="/settings">{t('family.account.settings_link')}</Link>
      </p>
    </div>
  );
}
