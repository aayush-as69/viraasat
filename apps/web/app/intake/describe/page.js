'use client';
// Describe the accounts in your own words (typed or spoken). Nothing is decided until the person confirms each point.
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import { canSpeak, speak, stopSpeaking } from '@/lib/speech';
import { useMounted } from '@/lib/use-mounted';
import { ErrorNotice } from '@/components/ui/Shell';
import VoiceInput from '@/components/intake/VoiceInput';
import { sampleText } from '@/app/sample/sample-text';
import '@/components/intake/intake.css';

const MAX = 4000;

function Describe() {
  const { t, locale, info } = useI18n();
  const mounted = useMounted();
  const { state, dispatch } = useCase();
  const router = useRouter();
  const params = useSearchParams();
  const [text, setText] = useState(state.intake.text || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const voice = params.get('voice') === '1';

  const submit = async (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return setError({ message: t('intake.describe.empty') });
    setBusy(true);
    setError(null);
    try {
      const r = await api('/v1/intake/extract', { method: 'POST', body: { text: v } });
      dispatch({ type: 'INTAKE', patch: { method: 'description', text: v, extraction: r.extraction, decisions: {}, assetEdits: [], peopleEdits: [], newAssets: [], deceasedId: null } });
      router.push('/review');
    } catch (er) {
      setError(er);
      setBusy(false);
    }
  };

  return (
    <form className="iq-frame stack" onSubmit={submit}>
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('intake.describe.title')}</h1>
        <p className="muted">{t('intake.describe.lead')}</p>
      </header>
      <details className="card quiet">
        <summary>{t('intake.describe.example_h')}</summary>
        <p className="small">{sampleText(locale)}</p>
        {state.mode === 'sample' ? (
          <button type="button" className="btn ghost small" onClick={() => setText(sampleText(locale))}>
            {t('intake.describe.use_example')}
          </button>
        ) : (
          <p className="small muted">{t('intake.describe.example_note')}</p>
        )}
      </details>
      {voice ? <VoiceInput onText={(s) => setText((prev) => (prev ? `${prev} ${s}` : s).slice(0, MAX))} /> : null}
      <div className="desc-box stack" style={{ '--space': '6px' }}>
        <label htmlFor="desc">{t('intake.describe.label')}</label>
        <p id="desc-help" className="small muted">
          {t('intake.describe.help')}
        </p>
        <textarea id="desc" aria-describedby="desc-help desc-count" value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} lang={info?.htmlLang} />
        <p id="desc-count" className="small muted char-count" aria-live="polite">
          {t('intake.describe.count', { n: text.length, max: MAX })}
        </p>
      </div>
      <div className="row iq-tools">
        {!voice ? (
          <Link className="btn ghost" href="/intake/describe?voice=1">
            {t('intake.describe.speak_instead')}
          </Link>
        ) : null}
        {mounted && canSpeak() && text ? (
          <button
            type="button"
            className="btn ghost"
            aria-pressed={speaking}
            onClick={() => {
              if (speaking) {
                stopSpeaking();
                setSpeaking(false);
              } else {
                setSpeaking(true);
                speak(text, info?.speech, { onEnd: () => setSpeaking(false) });
              }
            }}
          >
            {speaking ? t('common.stop') : t('intake.describe.read_back')}
          </button>
        ) : null}
      </div>
      <ErrorNotice error={error} />
      <div className="row iq-nav">
        <Link className="btn ghost" href="/start">
          {t('common.back')}
        </Link>
        <button type="submit" className="btn primary" disabled={busy || !text.trim()}>
          {busy ? t('intake.describe.reading') : t('intake.describe.submit')}
        </button>
      </div>
      <p className="small muted">{t('intake.describe.privacy')}</p>
    </form>
  );
}

export default function DescribePage() {
  return (
    <Suspense fallback={null}>
      <Describe />
    </Suspense>
  );
}
