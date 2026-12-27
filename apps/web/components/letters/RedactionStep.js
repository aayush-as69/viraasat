'use client';
// Step 3: show exactly what would leave the device before the letter is read, with numbers that look like
// account, Aadhaar, PAN, phone or email details hidden. The person chooses which version is read.
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import { redactionKeepsLines } from './letter-logic';

export default function RedactionStep({ text, busy, onBack, onNext }) {
  const { t } = useI18n();
  const { online } = useCase();
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [choice, setChoice] = useState('redacted');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    api('/v1/letters/redaction-preview', { method: 'POST', body: { text } })
      .then((p) => live && setPreview(p))
      .catch((e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [text, attempt]);

  const hidden = preview?.replacements?.length || 0;
  const keepsLines = preview ? redactionKeepsLines(text, preview.redacted_text) : true;

  return (
    <section className="card stack" aria-labelledby="rd-title">
      <h2 id="rd-title">{t('letters.rd.title')}</h2>
      <p className="small" style={{ marginTop: 0 }}>{t('letters.rd.lead')}</p>
      {error ? <ErrorNotice error={error} onRetry={() => setAttempt((a) => a + 1)} /> : !preview ? <Loading /> : (
        <>
          <p className="small" aria-live="polite">
            <strong>{hidden ? t('letters.rd.hidden_n', { n: hidden }) : t('letters.rd.hidden_none')}</strong>
          </p>
          {hidden ? (
            <ul className="small letters-redact-list">
              {Object.entries(
                preview.replacements.reduce((acc, r) => ({ ...acc, [r.label]: (acc[r.label] || 0) + 1 }), {}),
              ).map(([label, n]) => (
                <li key={label}>
                  {label} × {n}
                </li>
              ))}
            </ul>
          ) : null}
          <details className="letters-lines" open>
            <summary>{t('letters.rd.preview_summary')}</summary>
            <pre className="letters-pre" aria-label={t('letters.rd.preview_summary')}>{preview.redacted_text}</pre>
          </details>

          <fieldset className="letters-fieldset">
            <legend><strong>{t('letters.rd.choose')}</strong></legend>
            <label className="letters-radio">
              <input type="radio" name="rd-choice" value="redacted" checked={choice === 'redacted'} onChange={() => setChoice('redacted')} disabled={!keepsLines} />
              <span>
                {t('letters.rd.use_redacted')}
                <br />
                <span className="small muted">{keepsLines ? t('letters.rd.use_redacted_hint') : t('letters.rd.lines_shifted')}</span>
              </span>
            </label>
            <label className="letters-radio">
              <input type="radio" name="rd-choice" value="full" checked={choice === 'full' || !keepsLines} onChange={() => setChoice('full')} />
              <span>
                {t('letters.rd.use_full')}
                <br />
                <span className="small muted">{t('letters.rd.use_full_hint')}</span>
              </span>
            </label>
          </fieldset>
          <p className="notice small" style={{ margin: 0 }}>{t('letters.rd.where')}</p>
        </>
      )}
      <div className="row">
        <button type="button" className="btn" onClick={onBack} disabled={busy}>
          {t('common.back')}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!preview || busy || !online}
          onClick={() => onNext({ redacted: keepsLines && choice === 'redacted', redactedText: preview.redacted_text })}
        >
          <Icon name="search" /> {busy ? t('letters.rd.reading') : t('letters.rd.read')}
        </button>
      </div>
      {!online ? <p className="small error-text">{t('letters.offline')}</p> : null}
    </section>
  );
}
