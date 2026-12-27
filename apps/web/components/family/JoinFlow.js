'use client';
// Accept an invitation. The token arrives in the URL fragment (#...), which browsers never send to a server.
// It is read once into memory and removed from the address bar and history.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { acceptInvite, parseInviteFragment } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import AuthForms from './AuthForms';
import HelperTasks from './HelperTasks';
import { useAccount } from './useAccount';

export default function JoinFlow() {
  const { t } = useI18n();
  const { user, loading, refresh } = useAccount();
  const token = useRef(null);
  const [hasToken, setHasToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [expired, setExpired] = useState(false);
  const [joined, setJoined] = useState(null);

  useEffect(() => {
    const found = parseInviteFragment(window.location.hash);
    if (found) {
      token.current = found;
      window.history.replaceState(null, '', window.location.pathname);
    }
    setHasToken(!!token.current);
  }, []);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const r = await acceptInvite(token.current);
      token.current = null; // single use: forget it
      setJoined(r);
    } catch (e) {
      if (e.status === 410 || e.code === 'invite_expired') {
        token.current = null;
        setExpired(true);
      } else setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (joined) {
    return (
      <div className="narrow stack">
        <h1>{t('family.join.joined_title')}</h1>
        <p className="notice" role="status">{t('family.join.joined_body', { role: t(`family.role.${joined.role}`) })}</p>
        {joined.role === 'helper' ? (
          <section className="stack" aria-labelledby="h-assigned">
            <h2 id="h-assigned">{t('family.helper.title')}</h2>
            <HelperTasks workspaceId={joined.workspace_id} />
          </section>
        ) : (
          <Link className="btn primary" href="/family">
            {t('family.join.open_family')}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="narrow stack">
      <h1>{t('family.join.title')}</h1>
      <p className="muted">{t('family.join.lead')}</p>
      {hasToken === null || loading ? <Loading /> : null}
      {expired ? (
        <div className="notice danger" role="alert">
          <p style={{ margin: 0 }}>{t('state.expired_invite')}</p>
          <p className="small" style={{ margin: '6px 0 0' }}>{t('family.join.expired_hint')}</p>
        </div>
      ) : null}
      {hasToken === false && !expired ? (
        <div className="notice warn" role="alert">
          <p style={{ margin: 0 }}>{t('family.join.no_token')}</p>
        </div>
      ) : null}
      {hasToken && !expired && !loading ? (
        <>
          <section className="card stack" aria-labelledby="h-what">
            <h2 id="h-what">{t('family.join.what_h')}</h2>
            <ul style={{ margin: 0 }}>
              <li>{t('family.join.what_1')}</li>
              <li>{t('family.join.what_2')}</li>
              <li>{t('family.join.what_3')}</li>
            </ul>
          </section>
          {user ? (
            <div className="card stack">
              <p style={{ margin: 0 }}>{t('family.join.as', { name: user.display_name || t('family.account.no_name') })}</p>
              <ErrorNotice error={error} />
              <button type="button" className="btn primary block" onClick={accept} disabled={busy} aria-busy={busy || undefined}>
                {busy ? t('common.loading') : t('family.join.accept')}
              </button>
            </div>
          ) : (
            <AuthForms intro={t('family.join.signin_first')} initial="register" onDone={refresh} />
          )}
        </>
      ) : null}
      <p className="small muted">
        <Link href="/help">{t('family.join.help_link')}</Link>
      </p>
    </div>
  );
}
