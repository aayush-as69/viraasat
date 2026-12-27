'use client';
// What the letter asks for, checked against the reviewed material for the claim. Nothing is sent or changed:
// tasks and reminders are created only when the person ticks them, and reply drafts are only drafts.
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import { todayIso } from '@/lib/format';
import { ErrorNotice } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import { draftFileName, makeReminder, makeTask, remainingPlaceholders, suggestionsFromAnalysis } from './letter-logic';

const DRAFT_KINDS = ['acknowledgement', 'clarification', 'status_follow_up', 'missing_paperwork_response', 'grievance'];

export default function LetterResult({ letter, analysis, onDone }) {
  const { t, pick, locale } = useI18n();
  const { state, dispatch } = useCase();
  const today = todayIso();
  const suggestions = suggestionsFromAnalysis(analysis);
  const [picked, setPicked] = useState({});
  const [dates, setDates] = useState({});
  const [saved, setSaved] = useState('');
  const [kind, setKind] = useState('clarification');
  const [draft, setDraft] = useState(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const save = () => {
    const tasks = [];
    const reminders = [];
    for (const s of suggestions) {
      if (!picked[s.key]) continue;
      if (s.type === 'task') tasks.push(makeTask({ title: s.text, asset_id: letter.asset_id, letter_id: letter.id, line: s.line }));
      else {
        const date = s.kind === 'institution_stated_date' ? s.date : dates[s.key];
        if (!date) continue;
        reminders.push(makeReminder({ title: s.follow_up ? t('letters.res.follow_up_title', { issuer: letter.issuer }) : s.as_written, asset_id: letter.asset_id, letter_id: letter.id, remind_on: date, kind: s.kind, as_written: s.as_written, line: s.line }));
      }
    }
    if (tasks.length) dispatch({ type: 'SLICE', slice: 'tasks', value: (prev) => [...(prev || []), ...tasks] });
    if (reminders.length) dispatch({ type: 'SLICE', slice: 'reminders', value: (prev) => [...(prev || []), ...reminders] });
    setSaved(t('letters.res.saved', { tasks: tasks.length, reminders: reminders.length }));
    setPicked({});
  };

  const makeDraft = async () => {
    setBusy(true);
    setError(null);
    try {
      const claim = letter.asset_id ? state.claims[letter.asset_id] : null;
      const chronology = (claim?.events || []).slice(-10).map((e) => ({ date: e.date, text: t(`claims.stage.${e.to}`) }));
      const r = await api('/v1/letters/draft', {
        method: 'POST',
        body: {
          kind,
          lang: locale === 'hi' || locale === 'mr' ? 'hi' : 'en',
          issuer: letter.issuer,
          reference: letter.reference ? letter.reference.slice(-4) : '',
          chronology,
          selected_requests: (analysis.requests || []).map((q) => ({ line: q.line, text: q.text })),
        },
      });
      setDraft(r);
      setBody(r.body);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = draftFileName(kind, today);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const left = remainingPlaceholders(body);

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="lr-h">
        <h2 id="lr-h">{t('letters.res.title', { issuer: letter.issuer })}</h2>
        {analysis.sample ? <p className="notice sample small">{t('letters.res.sample')}</p> : null}
        <p className="small muted">{pick(analysis.note)}</p>
      </section>

      {(analysis.flags || []).length ? (
        <section className="notice error stack" role="alert" aria-labelledby="lr-flags">
          <h2 id="lr-flags" style={{ fontSize: '1.05rem', margin: 0 }}>
            <Icon name="warning" size={20} /> {t('letters.res.flags_h')}
          </h2>
          {analysis.flags.map((f) => (
            <div key={f.line}>
              <p style={{ margin: 0 }}>
                <strong>{t('letters.res.line', { n: f.line })}</strong> “{f.text}”
              </p>
              <p className="small" style={{ margin: '4px 0 0' }}>
                {pick(f.message)}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <section className="stack" aria-labelledby="lr-req">
        <h2 id="lr-req" className="section-title">
          {t('letters.res.requests_h', { n: (analysis.requests || []).length })}
        </h2>
        {(analysis.requests || []).length === 0 ? <p className="muted">{t('letters.res.no_requests')}</p> : null}
        {(analysis.requests || []).map((r) => (
          <article key={r.line} className="card stack" style={{ '--space': '6px' }}>
            <p className="small muted" style={{ margin: 0 }}>
              {t('letters.res.line', { n: r.line })}
            </p>
            <p style={{ margin: 0 }}>
              <strong>“{r.text}”</strong>
            </p>
            {(r.evidence || []).length ? <p className="small" style={{ margin: 0 }}>{t('letters.res.matches')}</p> : null}
            {(r.gaps || []).map((g, i) => (
              <p key={i} className="small notice warn" style={{ margin: 0 }}>
                {pick(g)}
              </p>
            ))}
            {(r.dates || []).map((d, i) => (
              <p key={i} className="small" style={{ margin: 0 }}>
                {t('letters.res.date_as_written', { text: d.text })} {r.date_note ? pick(r.date_note) : ''}
              </p>
            ))}
            {r.question ? (
              <p className="small" style={{ margin: 0 }}>
                <span className="muted">{t('letters.res.ask')}</span> {pick(r.question)}
              </p>
            ) : null}
          </article>
        ))}
      </section>

      <section className="card stack" aria-labelledby="lr-sug">
        <h2 id="lr-sug" className="section-title">
          {t('letters.res.suggest_h')}
        </h2>
        <p className="small muted">{t('letters.res.suggest_lead')}</p>
        <ul className="list-plain stack" style={{ '--space': '8px' }}>
          {suggestions.map((s) => (
            <li key={s.key} className="stack" style={{ '--space': '4px' }}>
              <label className="choice-inline">
                <input type="checkbox" checked={Boolean(picked[s.key])} onChange={(e) => setPicked((p) => ({ ...p, [s.key]: e.target.checked }))} />
                <span>
                  {s.type === 'task'
                    ? t('letters.res.sug_task', { text: s.text })
                    : s.follow_up
                      ? t('letters.res.sug_follow_up')
                      : s.kind === 'institution_stated_date'
                        ? t('letters.res.sug_stated', { text: s.as_written })
                        : t('letters.res.sug_period', { text: s.as_written })}
                </span>
              </label>
              {s.needs_family_date && picked[s.key] ? (
                <label>
                  {t('letters.res.pick_date')}
                  <input type="date" min={today} value={dates[s.key] || ''} onChange={(e) => setDates((d) => ({ ...d, [s.key]: e.target.value }))} />
                </label>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="small muted">{t('letters.res.period_note')}</p>
        <button type="button" className="btn primary" onClick={save} disabled={!Object.values(picked).some(Boolean)}>
          {t('letters.res.save_selected')}
        </button>
        {saved ? <p role="status">{saved}</p> : null}
      </section>

      <section className="card stack" aria-labelledby="lr-draft">
        <h2 id="lr-draft" className="section-title">
          {t('letters.res.draft_h')}
        </h2>
        <p className="small muted">{t('letters.res.draft_lead')}</p>
        <label>
          {t('letters.res.draft_kind')}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {DRAFT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`letters.res.kind.${k}`)}
              </option>
            ))}
          </select>
        </label>
        {kind === 'grievance' ? <p className="small notice">{t('letters.res.grievance_note')}</p> : null}
        <button type="button" className="btn" onClick={makeDraft} disabled={busy}>
          {busy ? t('letters.res.drafting') : t('letters.res.make_draft')}
        </button>
        <ErrorNotice error={error} />
        {draft ? (
          <div className="stack" style={{ '--space': '8px' }}>
            <label htmlFor="draft-body">{t('letters.res.draft_body')}</label>
            <textarea id="draft-body" rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
            {left.length ? <p className="small notice warn">{t('letters.res.placeholders', { list: left.join(', ') })}</p> : null}
            <p className="small muted">{draft.note}</p>
            <div className="row">
              <button type="button" className="btn" onClick={copy}>
                {copied ? t('letters.res.copied') : t('letters.res.copy')}
              </button>
              <button type="button" className="btn ghost" onClick={download}>
                {t('letters.res.download')}
              </button>
            </div>
          </div>
        ) : null}
      </section>
      <button type="button" className="btn ghost" onClick={onDone}>
        {t('letters.res.another')}
      </button>
    </div>
  );
}
