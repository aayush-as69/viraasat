'use client';
// Read a letter from a bank or office: add the text, hide private details, confirm, then see what it asks for.
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase, evalBody } from '@/lib/store';
import { api } from '@/lib/api';
import { ErrorNotice } from '@/components/ui/Shell';
import LetterInput from '@/components/letters/LetterInput';
import RedactionStep from '@/components/letters/RedactionStep';
import LetterConfirm from '@/components/letters/LetterConfirm';
import LetterResult from '@/components/letters/LetterResult';
import { makeLetterRecord } from '@/components/letters/letter-logic';
import '@/components/claims/claims.css';
import '@/components/letters/letters.css';

export default function LettersPage() {
  const { t } = useI18n();
  const { state, dispatch, online } = useCase();
  const [step, setStep] = useState('input');
  const [input, setInput] = useState(null);
  const [red, setRed] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const reset = () => (setStep('input'), setInput(null), setRed(null), setResult(null), setError(null));

  const analyse = async (confirmed) => {
    setBusy(true);
    setError(null);
    try {
      const text = red?.redacted ? red.redactedText : confirmed.text;
      const facts = state.facts || { schema: 'viraasat.facts/1', jurisdiction: 'IN', revision: 1, people: [], deceased_id: null, assets: [] };
      const analysis = await api('/v1/letters/analyze', {
        method: 'POST',
        body: { ...evalBody({ ...state, facts }), text, issuer: confirmed.issuer, asset_id: confirmed.asset_id, received_on: confirmed.received_on, confirmed: true },
      });
      const letter = makeLetterRecord({ ...confirmed, text, analysis, analysed_redacted: Boolean(red?.redacted) });
      dispatch({ type: 'SLICE', slice: 'letters', value: (prev) => [...(prev || []), letter] });
      if (confirmed.asset_id)
        dispatch({ type: 'CLAIM_EVENT', assetId: confirmed.asset_id, event: { kind: 'communication', to: state.claims[confirmed.asset_id]?.stage || 'preparing', date: confirmed.received_on || new Date().toISOString().slice(0, 10), reportedBy: t('letters.res.reported_by'), verification: 'user_reported', channel: 'letter', direction: 'received', note: t('letters.res.event_note', { issuer: confirmed.issuer }) } });
      setResult({ letter, analysis });
      setStep('result');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="narrow stack">
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('letters.page.title')}</h1>
        <p className="muted">{t('letters.page.lead')}</p>
        <ol className="steps small" aria-label={t('letters.page.steps')}>
          {['input', 'redact', 'confirm', 'result'].map((s) => (
            <li key={s} aria-current={step === s ? 'step' : undefined}>
              {t(`letters.page.step.${s}`)}
            </li>
          ))}
        </ol>
      </header>
      {!online ? <p className="notice warn">{t('letters.offline')}</p> : null}
      <ErrorNotice error={error} />
      {step === 'input' ? <LetterInput initialText={input?.text || ''} onNext={(v) => (setInput(v), setStep('redact'))} /> : null}
      {step === 'redact' ? <RedactionStep text={input.text} busy={busy} onBack={() => setStep('input')} onNext={(v) => (setRed(v), setStep('confirm'))} /> : null}
      {step === 'confirm' ? <LetterConfirm draft={{ ...input, text: red?.redacted ? red.redactedText : input.text }} onBack={() => setStep('redact')} onNext={analyse} /> : null}
      {step === 'result' && result ? <LetterResult letter={result.letter} analysis={result.analysis} onDone={reset} /> : null}
      {busy ? <p role="status">{t('letters.rd.reading')}</p> : null}
    </div>
  );
}
