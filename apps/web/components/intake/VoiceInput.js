'use client';
// Speak instead of typing. Audio goes to the speech provider only after the person agrees, one clip at a time.
// The transcript is shown for editing before anything is read from it; audio is not kept.
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { MAX_CLIP_MS, canRecord, grantSpeechConsent, revokeSpeechConsent, speechProviderState, startRecording, transcribe } from '@/lib/speech';

export default function VoiceInput({ onText }) {
  const { t, locale } = useI18n();
  const { capabilities, session } = useCase();
  const [consent, setConsent] = useState(false);
  const [rec, setRec] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secs, setSecs] = useState(0);
  const tick = useRef(null);
  const provider = speechProviderState(capabilities);

  useEffect(() => () => {
    clearInterval(tick.current);
    rec?.cancel();
  }, [rec]);

  const send = async (blob) => {
    clearInterval(tick.current);
    setRec(null);
    if (!blob) return;
    setBusy(true);
    try {
      const r = await transcribe(blob, locale, session?.csrf_token);
      onText(r.text || '');
    } catch (e) {
      setError(t(`intake.voice.error.${e.code === 'consent_required' ? 'consent' : 'transcribe'}`));
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setError('');
    try {
      const c = await startRecording({ maxMs: MAX_CLIP_MS, onAutoStop: send });
      setRec(c);
      setSecs(0);
      tick.current = setInterval(() => setSecs((s) => s + 1), 1000);
    } catch (e) {
      setError(t(`intake.voice.mic.${e.code || 'record_failed'}`));
    }
  };

  if (provider !== 'ready') {
    return (
      <div className="voice notice" role="note">
        <p style={{ margin: 0 }}>
          <strong>{t('intake.voice.unavailable_title')}</strong>
        </p>
        <p className="small" style={{ margin: '6px 0 0' }}>
          {provider === 'missing_credentials' ? t('intake.voice.not_configured') : t('intake.voice.unavailable')}
        </p>
      </div>
    );
  }
  if (!canRecord()) return <p className="notice warn">{t('intake.voice.mic.unsupported')}</p>;

  return (
    <div className="voice stack" style={{ '--space': '10px' }}>
      {!consent ? (
        <>
          <p style={{ margin: 0 }}>{t('intake.voice.consent_body')}</p>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                await grantSpeechConsent(session?.csrf_token);
                setConsent(true);
              } catch {
                setError(t('intake.voice.error.consent'));
              }
            }}
          >
            {t('intake.voice.consent_yes')}
          </button>
        </>
      ) : rec ? (
        <>
          <p className="rec-indicator" role="status">
            <span className="rec-dot" aria-hidden="true" />
            {t('intake.voice.recording', { secs, max: MAX_CLIP_MS / 1000 })}
          </p>
          <div className="row">
            <button type="button" className="btn primary" onClick={async () => send(await rec.stop())}>
              {t('intake.voice.stop')}
            </button>
            <button type="button" className="btn ghost" onClick={() => (rec.cancel(), clearInterval(tick.current), setRec(null))}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button type="button" className="btn primary" onClick={start} disabled={busy}>
            {busy ? t('intake.voice.transcribing') : t('intake.voice.start')}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              await revokeSpeechConsent(session?.csrf_token).catch(() => {});
              setConsent(false);
            }}
          >
            {t('intake.voice.consent_withdraw')}
          </button>
        </div>
      )}
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
