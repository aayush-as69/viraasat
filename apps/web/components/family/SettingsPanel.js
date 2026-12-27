'use client';
// Language, separate revocable consents, device saving and a full reset.
import Link from 'next/link';
import { useState } from 'react';
import { LOCALES, useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { CONSENT_KINDS, clearSession, setConsent } from '@/lib/workspace';
import { ErrorNotice } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import ConfirmDialog from './ConfirmDialog';
import { useAccount } from './useAccount';

// Which provider each consent unlocks, so the screen can say whether it is set up here.
const PROVIDER_FOR = { external_ai: 'gemini', speech: 'gnani', document_processing: 'ocr_server', sharing: null };

export default function SettingsPanel() {
  const { t, locale, setLocale } = useI18n();
  const { capabilities, refreshCapabilities, refreshSession, dispatch, state } = useCase();
  const { user } = useAccount();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [said, setSaid] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const granted = new Set(capabilities?.consents || []);

  async function toggle(kind, on) {
    setBusy(kind);
    setError(null);
    try {
      await setConsent(kind, on);
      await refreshCapabilities();
      setSaid(on ? t('settings.consent.on_said', { what: t(`settings.consent.${kind}`) }) : t('settings.consent.off_said', { what: t(`settings.consent.${kind}`) }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setResetting(true);
    setError(null);
    try {
      dispatch({ type: 'RESET' });
      await clearSession();
      await refreshSession();
      await refreshCapabilities();
      setConfirmReset(false);
      setSaid(t('settings.reset.done'));
    } catch (e) {
      setError(e);
    } finally {
      setResetting(false);
    }
  }

  const providerState = (kind) => {
    const name = PROVIDER_FOR[kind];
    if (!name || !capabilities?.providers?.[name]) return null;
    return capabilities.providers[name].configured ? 'ready' : 'missing';
  };

  return (
    <div className="narrow stack">
      <h1>{t('settings.title')}</h1>
      <p className="muted">{t('settings.lead')}</p>
      <div role="status" aria-live="polite">
        {said ? <p className="notice">{said}</p> : null}
      </div>
      <ErrorNotice error={error} />

      <section className="card stack" aria-labelledby="h-lang">
        <h2 id="h-lang">{t('settings.lang.title')}</h2>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="sr-only">{t('settings.lang.title')}</legend>
          <ul className="list-plain">
            {LOCALES.map((l) => (
              <li key={l.code}>
                <label className="v-check" lang={l.htmlLang}>
                  <input type="radio" name="lang" value={l.code} checked={locale === l.code} onChange={() => setLocale(l.code)} />
                  <span>{l.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <p className="small muted" style={{ margin: 0 }}>{t('settings.lang.note')}</p>
      </section>

      <section className="card stack" aria-labelledby="h-consent">
        <h2 id="h-consent">{t('settings.consent.title')}</h2>
        <p style={{ margin: 0 }}>{t('settings.consent.lead')}</p>
        <p className="notice small" style={{ margin: 0 }}>
          <Icon name="mic" size={18} /> {t('settings.consent.mic_note')}
        </p>
        {!capabilities ? <p className="small muted">{t('settings.consent.loading')}</p> : null}
        <ul className="list-plain">
          {CONSENT_KINDS.map((kind) => {
            const on = granted.has(kind);
            const ps = providerState(kind);
            return (
              <li key={kind} className="v-member">
                <div className="v-toggle">
                  <div>
                    <h3 style={{ margin: '0 0 4px' }}>{t(`settings.consent.${kind}`)}</h3>
                    <p className="small" style={{ margin: '0 0 4px' }}>
                      <strong>{t('settings.consent.sends')}</strong> {t(`settings.consent.${kind}_sends`)}
                    </p>
                    <p className="small" style={{ margin: '0 0 4px' }}>
                      <strong>{t('settings.consent.to')}</strong> {t(`settings.consent.${kind}_to`)}
                    </p>
                    <p className="small muted" style={{ margin: 0 }}>{t(`settings.consent.${kind}_without`)}</p>
                    {ps === 'missing' ? <p className="small badge" style={{ marginTop: 6 }}>{t('settings.consent.not_set_up')}</p> : null}
                  </div>
                  <label className="v-switch">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={on}
                      aria-checked={on}
                      disabled={!capabilities || busy === kind}
                      onChange={(e) => toggle(kind, e.target.checked)}
                    />
                    <span>{on ? t('settings.consent.on') : t('settings.consent.off')}</span>
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="small muted" style={{ margin: 0 }}>{user ? t('settings.consent.kept_account') : t('settings.consent.kept_guest')}</p>
      </section>

      <section className="card stack" aria-labelledby="h-save">
        <h2 id="h-save">{t('settings.save.title')}</h2>
        <p style={{ margin: 0 }}>{t(`settings.save.now_${state.save === 'device' ? 'device' : state.save === 'workspace' ? 'workspace' : 'memory'}`)}</p>
        <div className="row">
          <Link className="btn" href="/resume">
            <Icon name="lock" size={20} /> {t('settings.save.device')}
          </Link>
          <Link className="btn" href={user ? '/save' : '/account'}>
            <Icon name="people" size={20} /> {t('settings.save.workspace')}
          </Link>
        </div>
        <p className="small muted" style={{ margin: 0 }}>{t('settings.save.compare')}</p>
      </section>

      <section className="card stack" aria-labelledby="h-account">
        <h2 id="h-account">{t('settings.account.title')}</h2>
        <p style={{ margin: 0 }}>{user ? t('settings.account.signed_in') : t('settings.account.guest')}</p>
        <div className="row">
          <Link className="btn" href="/account">{t('settings.account.manage')}</Link>
          <Link className="btn ghost" href="/privacy">{t('settings.account.privacy')}</Link>
        </div>
      </section>

      <section className="card stack" aria-labelledby="h-reset">
        <h2 id="h-reset">{t('settings.reset.title')}</h2>
        <p style={{ margin: 0 }}>{t('settings.reset.body')}</p>
        <div>
          <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
            {t('settings.reset.button')}
          </button>
        </div>
      </section>
      <ConfirmDialog
        open={confirmReset}
        danger
        busy={resetting}
        title={t('settings.reset.confirm_title')}
        confirmLabel={t('settings.reset.confirm')}
        onCancel={() => setConfirmReset(false)}
        onConfirm={reset}
      >
        <ul>
          <li>{t('settings.reset.li1')}</li>
          <li>{t('settings.reset.li2')}</li>
          <li>{t('settings.reset.li3')}</li>
        </ul>
      </ConfirmDialog>
    </div>
  );
}
