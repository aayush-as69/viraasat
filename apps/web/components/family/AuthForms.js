'use client';
// Sign in or create an account. Used on /account, /save and /join so the person never loses their place.
import { useId, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { login, register } from '@/lib/workspace';
import './family.css';

export function authErrorKey(e) {
  if (!e) return null;
  if (e.code === 'lost_connection') return 'state.lost_connection';
  if (e.status === 401) return 'family.auth.err_wrong';
  if (e.status === 409) return 'family.auth.err_exists';
  if (e.status === 422) return 'family.auth.err_invalid';
  if (e.status === 429) return 'family.auth.err_rate';
  if (e.status === 403) return 'family.auth.err_forbidden';
  return 'state.error';
}

export default function AuthForms({ onDone, initial = 'signin', intro }) {
  const { t } = useI18n();
  const [mode, setMode] = useState(initial);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ids = { email: useId(), pw: useId(), name: useId(), pwHint: useId(), tabs: useId() };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = mode === 'signin' ? await login({ email, password }) : await register({ email, password, display_name: name });
      setPassword('');
      await onDone?.(r);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const tab = (m, key) => (
    <button
      type="button"
      role="tab"
      id={`${ids.tabs}-${m}`}
      aria-selected={mode === m}
      aria-controls={`${ids.tabs}-panel`}
      onClick={() => {
        setMode(m);
        setError(null);
      }}
    >
      {t(key)}
    </button>
  );

  return (
    <div className="card">
      {intro ? <p>{intro}</p> : null}
      <div className="v-tabs" role="tablist" aria-label={t('family.auth.tabs')}>
        {tab('signin', 'family.auth.signin')}
        {tab('register', 'family.auth.register')}
      </div>
      <form id={`${ids.tabs}-panel`} role="tabpanel" aria-labelledby={`${ids.tabs}-${mode}`} onSubmit={submit} noValidate={false}>
        {mode === 'register' ? (
          <div className="field">
            <label htmlFor={ids.name}>{t('family.auth.name')}</label>
            <input id={ids.name} type="text" autoComplete="nickname" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            <p className="hint">{t('family.auth.name_hint')}</p>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor={ids.email}>{t('family.auth.email')}</label>
          <input id={ids.email} type="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={ids.pw}>{t('family.auth.password')}</label>
          <input
            id={ids.pw}
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'register' ? 10 : undefined}
            maxLength={200}
            aria-describedby={ids.pwHint}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="hint" id={ids.pwHint}>
            {mode === 'register' ? t('family.auth.password_hint_new') : t('family.auth.password_hint')}
          </p>
        </div>
        {error ? (
          <p className="notice danger" role="alert" style={{ marginTop: 12 }}>
            {t(authErrorKey(error))}
          </p>
        ) : null}
        <button type="submit" className="btn primary block" style={{ marginTop: 16 }} disabled={busy} aria-busy={busy || undefined}>
          {busy ? t('common.loading') : mode === 'signin' ? t('family.auth.signin_go') : t('family.auth.register_go')}
        </button>
      </form>
      <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>
        {t('family.auth.privacy_note')}
      </p>
    </div>
  );
}
