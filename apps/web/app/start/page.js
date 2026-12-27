'use client';
// Choose how to describe the accounts, and whether to work with the sample banks or the family's own banks.
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';
import '@/components/intake/intake.css';

export default function StartPage() {
  const { t } = useI18n();
  const { state, dispatch } = useCase();
  const setMode = (mode) => dispatch({ type: 'SET_MODE', mode });
  return (
    <div className="iq-frame stack">
      <header className="stack" style={{ '--space': '8px' }}>
        <h1>{t('intake.start.title')}</h1>
        <p className="muted">{t('intake.start.lead')}</p>
      </header>

      <fieldset className="fieldset-plain stack" style={{ '--space': '10px' }}>
        <legend>{t('intake.start.mode_q')}</legend>
        {['named', 'sample'].map((m) => (
          <label key={m} className="choice radio-card">
            <input type="radio" name="mode" checked={state.mode === m} onChange={() => setMode(m)} />
            <span>
              <strong>{t(`intake.start.mode.${m}`)}</strong>
              <span className="iq-sub small muted" style={{ display: 'block' }}>
                {t(`intake.start.mode.${m}_hint`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <h2 className="section-title">{t('intake.start.method_q')}</h2>
      <ul className="iq-answers">
        <li>
          <Link className="choice iq-answer" href="/intake/guided">
            <Icon name="list" size={26} />
            <span>
              {t('intake.start.guided')}
              <span className="iq-sub">{t('intake.start.guided_hint')}</span>
            </span>
          </Link>
        </li>
        <li>
          <Link className="choice iq-answer" href="/intake/describe">
            <Icon name="write" size={26} />
            <span>
              {t('intake.start.describe')}
              <span className="iq-sub">{t('intake.start.describe_hint')}</span>
            </span>
          </Link>
        </li>
        <li>
          <Link className="choice iq-answer" href="/intake/describe?voice=1">
            <Icon name="mic" size={26} />
            <span>
              {t('intake.start.speak')}
              <span className="iq-sub">{t('intake.start.speak_hint')}</span>
            </span>
          </Link>
        </li>
      </ul>

      <div className="notice" role="note">
        <p style={{ margin: 0 }}>
          <strong>{t('intake.start.never_title')}</strong>
        </p>
        <p className="small" style={{ margin: '6px 0 0' }}>
          {t('intake.start.never_body')}
        </p>
      </div>
      {state.facts ? (
        <p className="small">
          {t('intake.start.has_case')} <Link href="/home">{t('intake.start.go_home')}</Link>
        </p>
      ) : null}
    </div>
  );
}
