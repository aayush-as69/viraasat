'use client';
// The in-claim assistant. It looks things up for one claim through the API and renders the answer by kind.
// It cannot change facts, publish policy, send messages or submit claims, and it never shows a simulated answer.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { evalBody, useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';
import { EmptyState, ErrorNotice } from '@/components/ui/Shell';
import { CitationChips } from './Citations';
import { canSpeak, hasVoice, speak, stopSpeaking } from '@/lib/speech';
import { aiAvailability, apiLang, matchedFacts, speakableText } from './ask-logic';
import './ask.css';

const SECRET = /\b(otp|password|passcode|pin|cvv|mpin)\b|पासवर्ड|ओटीपी|(?<!\d)\d{6,}(?!\d)|\b\d{4}\s\d{4}\s\d{4}\b/i;
const SUGGESTIONS = ['why', 'missing', 'documents', 'forms', 'sources', 'whatif'];

export default function AskPanel({ assetId }) {
  const { t, locale } = useI18n();
  const { state, capabilities, online } = useCase();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]); // [{id, question, answer?, error?}] kept in memory only
  const [busy, setBusy] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const ai = aiAvailability(capabilities);

  // A different claim starts a fresh conversation, so one claim's answers never sit under another's.
  useEffect(() => {
    setHistory([]);
  }, [assetId]);

  if (!state.facts) {
    return (
      <section className="card ask-panel" aria-labelledby="ask-title">
        <h2 id="ask-title" className="ask-h">{t('ask.title')}</h2>
        <EmptyState>{t('ask.no_facts')}</EmptyState>
        <Link className="btn" href="/start">{t('ask.start_link')}</Link>
      </section>
    );
  }

  async function ask(q) {
    const text = (q || '').trim();
    if (!text || busy) return;
    const id = `${Date.now()}-${history.length}`;
    if (SECRET.test(text)) {
      // Never send or keep a question that carries a password, OTP or long number.
      setHistory((h) => [...h, { id, question: t('ask.secret_masked'), answer: { kind: 'secret_refused', text: { en: t('ask.secret_refused') } } }]);
      setQuestion('');
      return;
    }
    setBusy(true);
    setHistory((h) => [...h, { id, question: text }]);
    try {
      const answer = await api('/v1/assistant/ask', {
        method: 'POST',
        body: evalBody(state, { question: text, asset_id: assetId || null, lang: apiLang(locale), use_ai: Boolean(ai.usable && useAi) }),
      });
      setHistory((h) => h.map((x) => (x.id === id ? { ...x, answer } : x)));
    } catch (error) {
      setHistory((h) => h.map((x) => (x.id === id ? { ...x, error } : x)));
    } finally {
      setBusy(false);
      setQuestion('');
    }
  }

  return (
    <section className="card ask-panel" aria-labelledby="ask-title">
      <h2 id="ask-title" className="ask-h">
        <Icon name="question" /> {t('ask.title')}
      </h2>
      <p className="small muted" style={{ marginTop: 0 }}>{t('ask.lead')}</p>
      <div className="notice small ask-limits" role="note">
        <strong>{t('ask.limits_title')}</strong> {t('ask.limits_body')}
      </div>

      <div className="ask-suggest" role="group" aria-label={t('ask.suggest_label')}>
        {SUGGESTIONS.map((k) => (
          <button key={k} type="button" className="btn ask-suggest-btn" disabled={busy || !online} onClick={() => ask(t(`ask.q.${k}`))}>
            {t(`ask.q.${k}`)}
          </button>
        ))}
      </div>

      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <label htmlFor={`ask-input-${assetId || 'none'}`}>{t('ask.input_label')}</label>
        <div className="ask-form-row">
          <input
            id={`ask-input-${assetId || 'none'}`}
            type="text"
            maxLength={600}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('ask.input_placeholder')}
            autoComplete="off"
          />
          <button type="submit" className="btn primary" disabled={busy || !question.trim() || !online}>
            {busy ? t('ask.asking') : t('ask.submit')}
          </button>
        </div>
        <p className="hint">{t('ask.input_hint')}</p>
        {!online ? <p className="small error-text">{t('ask.offline')}</p> : null}
        <AiLine ai={ai} useAi={useAi} setUseAi={setUseAi} />
      </form>

      <div className="ask-thread" aria-live="polite" aria-busy={busy}>
        {history.length === 0 ? <p className="small muted">{t('ask.empty')}</p> : null}
        {history.map((h) => (
          <article key={h.id} className="ask-turn">
            <p className="ask-q">
              <span className="sr-only">{t('ask.you_asked')}</span>
              {h.question}
            </p>
            {h.error ? (
              <ErrorNotice error={h.error} onRetry={() => ask(h.question)} />
            ) : !h.answer ? (
              <p className="muted small" role="status">{t('ask.asking')}</p>
            ) : (
              <Answer answer={h.answer} />
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function AiLine({ ai, useAi, setUseAi }) {
  const { t } = useI18n();
  if (ai.usable) {
    return (
      <label className="ask-ai-toggle small">
        <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> {t('ask.ai.toggle')}
      </label>
    );
  }
  return <p className="small muted" style={{ margin: '6px 0 0' }}>{ai.ready ? t('ask.ai.no_consent') : t('ask.ai.not_set_up')}</p>;
}

function Answer({ answer }) {
  const { t, pick } = useI18n();
  const { state } = useCase();
  const releaseId = answer.policy?.release_id || state.releaseId;
  const asset = state.facts?.assets?.find((a) => a.id === answer.asset_id);
  const sources = state.plan?.results?.find((r) => r.asset_id === answer.asset_id)?.sources || [];
  return (
    <div className={`ask-answer kind-${answer.kind}`}>
      <div className="row ask-answer-meta">
        <span className="badge">{t(`ask.kind.${answer.kind}`)}</span>
        {answer.sample ? <span className="badge sample">{t('ask.sample_label')}</span> : null}
        {answer.policy && !answer.policy.usable ? <span className="badge warn">{t('ask.policy_unusable')}</span> : null}
        {answer.ai?.used ? <span className="badge info">{t('ask.ai.used')}</span> : null}
        {answer.ai && !answer.ai.used && answer.ai.state !== 'not_requested' ? <span className="badge">{t('ask.ai.failed')}</span> : null}
      </div>

      {answer.kind === 'unverified' ? (
        <>
          <p>{pick(answer.text)}</p>
          {answer.ask_institution ? (
            <div className="notice ask-one-question">
              <p className="small" style={{ margin: 0 }}><strong>{t('ask.one_question')}</strong></p>
              <p style={{ margin: '4px 0 0' }}>{pick(answer.ask_institution)}</p>
            </div>
          ) : null}
        </>
      ) : answer.kind === 'missing' ? (
        <>
          {answer.missing?.length ? (
            <>
              <p>{t('ask.missing_lead')}</p>
              <ul className="ask-list">
                {answer.missing.map((f) => (
                  <li key={f}>
                    <strong>{t(`fact.${f}`)}</strong>
                  </li>
                ))}
              </ul>
              <p className="small muted">{pick(answer.text)}</p>
              <p className="small">
                {t('ask.correct_facts')} <Link href="/review">{t('ask.correct_link')}</Link>
              </p>
            </>
          ) : (
            <p>{pick(answer.text)}</p>
          )}
        </>
      ) : answer.kind === 'sources' ? (
        <>
          <p>{pick(answer.text)}</p>
          <ul className="list-plain ask-sources">
            {(answer.sources || []).map((s) => (
              <li key={s.id} className="card quiet">
                <p style={{ margin: 0 }}><strong>{s.title}</strong></p>
                <p className="small muted" style={{ margin: '2px 0 6px' }}>{s.publisher}</p>
                <dl className="kv small">
                  <dt>{t('ask.cites.effective')}</dt>
                  <dd>{s.effective_date || t('ask.cites.not_recorded')}</dd>
                  <dt>{t('ask.cites.checked')}</dt>
                  <dd>{s.last_checked || t('ask.cites.not_checked')}</dd>
                  <dt>{t('ask.cites.check_status')}</dt>
                  <dd>{t(`ask.check.${s.check_status}`)}</dd>
                  <dt>{t('ask.cites.review')}</dt>
                  <dd>{t(`ask.review.${s.review_state}`)}</dd>
                </dl>
              </li>
            ))}
          </ul>
          <p className="small muted">{t('ask.sources_note')}</p>
          <CitationChips ids={answer.citations} sources={sources} releaseId={releaseId} />
        </>
      ) : answer.kind === 'explain' ? (
        <>
          <p>{pick(answer.text)}</p>
          <ReadAloud answer={answer} />
          {answer.matched?.length ? (
            <>
              <p className="small" style={{ marginBottom: 4 }}><strong>{t('ask.matched_lead')}</strong></p>
              <ul className="ask-list small">
                {matchedFacts(answer.matched).map((m) => (
                  <li key={m.key}>
                    {m.isFact ? (
                      <>
                        {t(`fact.${m.key}`)}: <FactValue fact={asset?.[m.key]} />
                      </>
                    ) : (
                      t(`ask.pred.${m.key}`)
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <CitationChips ids={answer.citations} sources={sources} releaseId={releaseId} />
        </>
      ) : answer.kind === 'evidence' ? (
        <>
          <p className="small muted" style={{ marginBottom: 4 }}>{t('ask.evidence_lead')}</p>
          <p>{pick(answer.text)}</p>
          <ReadAloud answer={answer} />
          <CitationChips ids={answer.citations} sources={sources} releaseId={releaseId} />
        </>
      ) : answer.kind === 'documents' || answer.kind === 'forms' ? (
        <>
          <p className="small muted" style={{ marginBottom: 4 }}>{t(`ask.${answer.kind}_lead`)}</p>
          <p>{pick(answer.text) || t('ask.none_listed')}</p>
          <CitationChips ids={answer.citations} sources={sources} releaseId={releaseId} />
        </>
      ) : answer.kind === 'secret_refused' || answer.kind === 'cannot_act' ? (
        <p className="notice warn" role="note">{pick(answer.text)}</p>
      ) : answer.kind === 'whatif' ? (
        <>
          <p>{pick(answer.text)}</p>
          <Link className="btn" href={answer.asset_id ? `/compare?asset=${encodeURIComponent(answer.asset_id)}` : '/compare'}>
            <Icon name="compare" /> {t('ask.open_compare')}
          </Link>
        </>
      ) : (
        // summary, need_scope, out_of_scope: plain engine text
        <p>{pick(answer.text)}</p>
      )}
      <p className="small muted ask-foot">
        {t('ask.answer_foot', { date: answer.evaluated_on || '', version: answer.policy?.version || '' })}
      </p>
    </div>
  );
}

function FactValue({ fact }) {
  const { t } = useI18n();
  if (!fact) return <span>{t('factstate.unknown')}</span>;
  if (fact.state !== 'present') return <span>{t(`factstate.${fact.state}`)}</span>;
  const v = fact.value;
  if (typeof v === 'string') return <span>{t(`ask.val.${v}`) === `ask.val.${v}` ? v.replace(/_/g, ' ') : t(`ask.val.${v}`)}</span>;
  if (v && Array.isArray(v.nominees)) return <span>{t('ask.val.nominees', { n: v.nominees.length })}</span>;
  if (Array.isArray(v)) return <span>{t('ask.val.people', { n: v.length })}</span>;
  return <span>{t('factstate.present')}</span>;
}

/** On-device read-aloud for approved explanations only. Hidden when the device has no voice for the language. */
function ReadAloud({ answer }) {
  const { t, pick, info } = useI18n();
  const lang = info?.speech || 'en-IN';
  const [available, setAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const text = speakableText(answer, pick);

  useEffect(() => {
    if (!canSpeak()) return undefined;
    const synth = window.speechSynthesis;
    const update = () => setAvailable(hasVoice(lang));
    update();
    synth.addEventListener?.('voiceschanged', update);
    return () => {
      synth.removeEventListener?.('voiceschanged', update);
      stopSpeaking();
    };
  }, [lang]);

  if (!text || !available) return null;
  function toggle() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    if (speak(text, lang, { onEnd: () => setSpeaking(false) })) setSpeaking(true);
  }
  return (
    <p className="ask-readaloud">
      <button type="button" className="btn" onClick={toggle} aria-pressed={speaking}>
        <Icon name="speaker" /> {speaking ? t('common.stop') : t('ask.read_aloud')}
      </button>
      <span className="small muted"> {t('ask.read_aloud_note')}</span>
    </p>
  );
}
