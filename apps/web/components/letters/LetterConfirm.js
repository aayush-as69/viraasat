'use client';
// Step 2: the person confirms who sent the letter, which claim it belongs to and the text itself
// (OCR and PDF text can be wrong). Nothing is read until all three are confirmed.
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';
import { guessLetterDate, guessReference, numberedLines } from './letter-logic';

export default function LetterConfirm({ draft, onBack, onNext }) {
  const { t, pick } = useI18n();
  const { state } = useCase();
  const results = state.plan?.results || [];
  const assets = state.facts?.assets || [];
  const [assetId, setAssetId] = useState(draft.asset_id ?? (results[0]?.asset_id || ''));
  const institutionOf = (id) => assets.find((a) => a.id === id)?.institution?.name || '';
  const [issuer, setIssuer] = useState(draft.issuer || institutionOf(assetId));
  const [issuerTouched, setIssuerTouched] = useState(Boolean(draft.issuer));
  const [text, setText] = useState(draft.text);
  const [receivedOn, setReceivedOn] = useState(draft.received_on || '');
  const [reference, setReference] = useState(draft.reference ?? guessReference(draft.text));
  const [checks, setChecks] = useState({ issuer: false, claim: false, text: false });
  const lines = numberedLines(text);
  const ready = checks.issuer && checks.claim && checks.text && issuer.trim() && text.trim().length >= 10;

  function chooseAsset(id) {
    setAssetId(id);
    setChecks((c) => ({ ...c, claim: false }));
    if (!issuerTouched) setIssuer(institutionOf(id));
  }

  return (
    <section className="card stack" aria-labelledby="lc-title">
      <h2 id="lc-title">{t('letters.cf.title')}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{t('letters.cf.lead')}</p>
      {draft.origin === 'ocr_server' || draft.origin === 'pdf_local' ? (
        <p className="notice warn small">{t(draft.origin === 'ocr_server' ? 'letters.cf.ocr_warning' : 'letters.cf.pdf_warning')}</p>
      ) : null}

      <div className="field">
        <label htmlFor="lc-claim">{t('letters.cf.claim_label')}</label>
        <select id="lc-claim" value={assetId} onChange={(e) => chooseAsset(e.target.value)}>
          {results.map((r) => (
            <option key={r.asset_id} value={r.asset_id}>
              {pick(r.title)}
            </option>
          ))}
          <option value="">{t('letters.cf.no_claim')}</option>
        </select>
        <label className="letters-check">
          <input type="checkbox" checked={checks.claim} onChange={(e) => setChecks({ ...checks, claim: e.target.checked })} />
          <span>{t('letters.cf.claim_confirm')}</span>
        </label>
      </div>

      <div className="field">
        <label htmlFor="lc-issuer">{t('letters.cf.issuer_label')}</label>
        <input
          id="lc-issuer"
          type="text"
          maxLength={120}
          value={issuer}
          onChange={(e) => {
            setIssuer(e.target.value);
            setIssuerTouched(true);
            setChecks((c) => ({ ...c, issuer: false }));
          }}
          aria-describedby="lc-issuer-hint"
        />
        <p id="lc-issuer-hint" className="hint">{t('letters.cf.issuer_hint')}</p>
        <label className="letters-check">
          <input type="checkbox" checked={checks.issuer} onChange={(e) => setChecks({ ...checks, issuer: e.target.checked })} disabled={!issuer.trim()} />
          <span>{t('letters.cf.issuer_confirm')}</span>
        </label>
      </div>

      <div className="grid-2-even">
        <div className="field">
          <label htmlFor="lc-received">{t('letters.cf.received_label')}</label>
          <input id="lc-received" type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
          <p className="hint">{t('letters.cf.received_hint')}</p>
        </div>
        <div className="field">
          <label htmlFor="lc-ref">{t('letters.cf.reference_label')}</label>
          <input id="lc-ref" type="text" maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} />
          <p className="hint">{t('letters.cf.reference_hint')}</p>
        </div>
      </div>

      <div className="field">
        <label htmlFor="lc-text">{t('letters.cf.text_label')}</label>
        <textarea
          id="lc-text"
          rows={10}
          maxLength={12000}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setChecks((c) => ({ ...c, text: false }));
          }}
          spellCheck={false}
        />
        <details className="letters-lines">
          <summary>{t('letters.cf.lines_summary', { n: lines.length })}</summary>
          <ol className="letters-numbered" aria-label={t('letters.cf.lines_summary', { n: lines.length })}>
            {lines.map((l) => (
              <li key={l.n} value={l.n}>
                {l.text || '\u00a0'}
              </li>
            ))}
          </ol>
        </details>
        <label className="letters-check">
          <input type="checkbox" checked={checks.text} onChange={(e) => setChecks({ ...checks, text: e.target.checked })} />
          <span>{t('letters.cf.text_confirm')}</span>
        </label>
      </div>

      <div className="row">
        <button type="button" className="btn" onClick={onBack}>
          {t('common.back')}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!ready}
          onClick={() =>
            onNext({
              text: text.trim(),
              issuer: issuer.trim(),
              asset_id: assetId || null,
              received_on: receivedOn || null,
              letter_date: guessLetterDate(text),
              reference: reference.trim(),
            })
          }
        >
          {t('letters.cf.next')} <Icon name="arrow" />
        </button>
      </div>
      {!ready ? <p className="small muted" aria-live="polite">{t('letters.cf.need_checks')}</p> : null}
    </section>
  );
}
