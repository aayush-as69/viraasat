'use client';
// Claim tracker: the institution's stage, a timeline of what happened, and a form to record the next event.
// Stages follow the API's transition table. Readiness and authority review are kept apart from the stage.
import { useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { formatDate, todayIso } from '@/lib/format';
import { ErrorNotice } from '@/components/ui/Shell';
import { useTransitions } from './hooks';
import { CHANNELS, addDays, buildEvent, correctionStages, institutionStatus, nextStages, redactReference, timeline, validateEvent } from './logic';

function blankDraft(today) {
  return { kind: 'stage', to: '', date: today, reportedBy: '', verification: 'user_reported', channel: '', direction: 'sent', note: '', documentKey: '', deadline: '', corrects: null };
}

export default function ClaimTracker({ assetId, result }) {
  const { t, locale, pick } = useI18n();
  const { state, dispatch } = useCase();
  const { transitions, error, retry } = useTransitions();
  const claim = state.claims[assetId] || { stage: 'preparing', events: [] };
  const today = todayIso();
  const [draft, setDraft] = useState(() => blankDraft(today));
  const [errors, setErrors] = useState([]);
  const [open, setOpen] = useState(false);
  const [refInput, setRefInput] = useState('');
  const [refError, setRefError] = useState('');
  const [follow, setFollow] = useState(claim.followUp?.date || '');
  const events = useMemo(() => timeline(claim.events), [claim.events]);
  const inst = institutionStatus(transitions, claim.events);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const held = (result?.checklist || []).filter((i) => ['attached', 'checked'].includes(state.statuses[i.key]?.state));

  const stageChoices = draft.kind === 'correction' ? correctionStages(transitions, claim.events, draft.corrects) : nextStages(transitions, claim.stage);

  const submit = (e) => {
    e.preventDefault();
    const check = validateEvent(draft, { transitions, stage: claim.stage, today });
    if (draft.kind === 'correction' && draft.to && !stageChoices.includes(draft.to)) check.errors.push('stage_invalid');
    if (check.errors.length) {
      setErrors(check.errors);
      return;
    }
    dispatch({ type: 'CLAIM_EVENT', assetId, event: buildEvent(draft, claim.stage) });
    setErrors([]);
    setDraft(blankDraft(today));
    setOpen(false);
  };

  const saveRef = () => {
    const r = redactReference(refInput);
    if (!r.ok) return setRefError(t(`claims.tracker.ref_error.${r.error}`));
    dispatch({ type: 'CLAIM_PATCH', assetId, patch: { reference: r.value } });
    setRefInput('');
    setRefError('');
  };

  const saveFollow = (date) => {
    setFollow(date);
    dispatch({ type: 'CLAIM_PATCH', assetId, patch: { followUp: date ? { date, done: false, label: pick(result?.title) } : null } });
  };

  return (
    <section className="card stack tracker" aria-labelledby={`tracker-${assetId}`}>
      <h2 id={`tracker-${assetId}`} className="section-title">
        {t('claims.tracker.title')}
      </h2>
      <ErrorNotice error={error} onRetry={retry} />
      <dl className="kv">
        <dt>{t('claims.tracker.your_stage')}</dt>
        <dd>{t(`claims.stage.${claim.stage || 'preparing'}`)}</dd>
        <dt>{t('claims.tracker.institution_said')}</dt>
        <dd>
          {inst ? `${t(`claims.stage.${inst.stage}`)} · ${formatDate(inst.date, locale)} · ${t(`claims.tracker.verification.${inst.verification}`)}` : t('claims.tracker.institution_none')}
        </dd>
        <dt>{t('claims.tracker.reference')}</dt>
        <dd>{claim.reference || t('claims.tracker.reference_none')}</dd>
      </dl>

      <div className="stack" style={{ '--space': '6px' }}>
        <label htmlFor={`ref-${assetId}`}>{t('claims.tracker.reference_label')}</label>
        <p className="small muted" id={`ref-help-${assetId}`}>
          {t('claims.tracker.reference_help')}
        </p>
        <div className="row">
          <input id={`ref-${assetId}`} aria-describedby={`ref-help-${assetId}`} value={refInput} onChange={(e) => setRefInput(e.target.value)} autoComplete="off" inputMode="text" maxLength={24} />
          <button type="button" className="btn" onClick={saveRef}>
            {t('common.save')}
          </button>
        </div>
        {refError ? (
          <p className="error-text" role="alert">
            {refError}
          </p>
        ) : null}
      </div>

      <div className="stack" style={{ '--space': '6px' }}>
        <label htmlFor={`follow-${assetId}`}>{t('claims.tracker.follow_label')}</label>
        <p className="small muted">{t('claims.tracker.follow_help')}</p>
        <div className="row">
          <input id={`follow-${assetId}`} type="date" min={today} value={follow} onChange={(e) => saveFollow(e.target.value)} />
          {follow ? (
            <>
              <button type="button" className="btn ghost" onClick={() => saveFollow(addDays(follow, 7))}>
                {t('claims.tracker.snooze_week')}
              </button>
              <button type="button" className="btn ghost" onClick={() => saveFollow('')}>
                {t('common.remove')}
              </button>
            </>
          ) : null}
        </div>
      </div>

      <h3 className="small">{t('claims.tracker.timeline_h')}</h3>
      {events.length === 0 ? <p className="muted">{t('claims.tracker.timeline_empty')}</p> : null}
      <ol className="timeline">
        {events.map((e) => (
          <li key={e.seq} className={e.correctedBy ? 'corrected' : ''}>
            <p className="small muted" style={{ margin: 0 }}>
              {formatDate(e.date, locale)} · {t(`claims.tracker.kind.${e.kind || 'stage'}`)} · {t(`claims.tracker.verification.${e.verification}`)}
            </p>
            <p style={{ margin: '2px 0' }}>
              {(e.kind || 'stage') === 'communication'
                ? t('claims.tracker.comm_line', { channel: t(`claims.tracker.channel.${e.channel || 'other'}`), direction: t(`claims.tracker.direction.${e.direction || 'sent'}`) })
                : t('claims.tracker.stage_line', { from: t(`claims.stage.${e.from || 'preparing'}`), to: t(`claims.stage.${e.to}`) })}
            </p>
            {e.note ? <p className="small" style={{ margin: 0 }}>{e.note}</p> : null}
            {e.deadline ? <p className="small" style={{ margin: 0 }}>{t('claims.tracker.deadline_line', { date: formatDate(e.deadline, locale) })}</p> : null}
            <p className="small muted" style={{ margin: 0 }}>
              {t('claims.tracker.reported_by', { who: e.reportedBy })}
              {e.correctedBy ? ` · ${t('claims.tracker.corrected_by', { n: e.correctedBy })}` : ''}
              {e.corrects ? ` · ${t('claims.tracker.corrects', { n: e.corrects })}` : ''}
            </p>
            {!e.correctedBy && e.kind !== 'correction' ? (
              <button
                type="button"
                className="btn ghost small"
                onClick={() => {
                  setDraft({ ...blankDraft(today), kind: 'correction', corrects: e.seq, to: '' });
                  setOpen(true);
                }}
              >
                {t('claims.tracker.correct')}
              </button>
            ) : null}
          </li>
        ))}
      </ol>

      {!open ? (
        <button type="button" className="btn primary" onClick={() => setOpen(true)}>
          {t('claims.tracker.record')}
        </button>
      ) : (
        <form className="stack tracker-form" onSubmit={submit} noValidate>
          <fieldset>
            <legend>{t('claims.tracker.what_happened')}</legend>
            {['stage', 'communication', 'correction'].map((k) => (
              <label key={k} className="choice-inline">
                <input type="radio" name={`kind-${assetId}`} checked={draft.kind === k} onChange={() => set({ kind: k, to: '' })} disabled={k === 'correction' && !draft.corrects} />
                {t(`claims.tracker.kind.${k}`)}
              </label>
            ))}
          </fieldset>
          {draft.kind !== 'communication' ? (
            <label>
              {t('claims.tracker.new_stage')}
              <select value={draft.to} onChange={(e) => set({ to: e.target.value })}>
                <option value="">{t('claims.tracker.choose')}</option>
                {stageChoices.map((s) => (
                  <option key={s} value={s}>
                    {t(`claims.stage.${s}`)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="row">
              <label>
                {t('claims.tracker.channel_label')}
                <select value={draft.channel} onChange={(e) => set({ channel: e.target.value })}>
                  <option value="">{t('claims.tracker.choose')}</option>
                  {CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {t(`claims.tracker.channel.${c}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('claims.tracker.direction_label')}
                <select value={draft.direction} onChange={(e) => set({ direction: e.target.value })}>
                  <option value="sent">{t('claims.tracker.direction.sent')}</option>
                  <option value="received">{t('claims.tracker.direction.received')}</option>
                </select>
              </label>
            </div>
          )}
          <div className="row">
            <label>
              {t('claims.tracker.date')}
              <input type="date" max={today} value={draft.date} onChange={(e) => set({ date: e.target.value })} />
            </label>
            <label>
              {t('claims.tracker.who')}
              <input value={draft.reportedBy} onChange={(e) => set({ reportedBy: e.target.value.slice(0, 40) })} placeholder={t('claims.tracker.who_hint')} />
            </label>
          </div>
          <fieldset>
            <legend>{t('claims.tracker.how_known')}</legend>
            {['user_reported', 'institution_verified'].map((v) => (
              <label key={v} className="choice-inline">
                <input type="radio" name={`ver-${assetId}`} checked={draft.verification === v} onChange={() => set({ verification: v })} />
                {t(`claims.tracker.verification.${v}`)}
              </label>
            ))}
          </fieldset>
          {draft.verification === 'institution_verified' ? (
            <>
              <label>
                {t('claims.tracker.which_document')}
                <select value={draft.documentKey} onChange={(e) => set({ documentKey: e.target.value })}>
                  <option value="">{t('claims.tracker.choose')}</option>
                  {held.map((i) => (
                    <option key={i.key} value={i.key}>
                      {pick(i.name)}
                    </option>
                  ))}
                  <option value="institution_letter">{t('claims.tracker.institution_letter')}</option>
                </select>
              </label>
              <label>
                {t('claims.tracker.deadline_label')}
                <input type="date" value={draft.deadline} onChange={(e) => set({ deadline: e.target.value })} />
              </label>
            </>
          ) : null}
          <label>
            {t('claims.tracker.note')}
            <textarea rows={3} maxLength={500} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
          </label>
          <p className="small muted">{t('claims.tracker.note_privacy')}</p>
          {errors.length ? (
            <ul className="error-text" role="alert">
              {errors.map((er) => (
                <li key={er}>{t(`claims.tracker.error.${er}`)}</li>
              ))}
            </ul>
          ) : null}
          <div className="row">
            <button type="submit" className="btn primary">
              {t('common.save')}
            </button>
            <button type="button" className="btn ghost" onClick={() => (setOpen(false), setErrors([]), setDraft(blankDraft(today)))}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
