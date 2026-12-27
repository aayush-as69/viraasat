'use client';
// Reminders and tasks the family chose. A date written by an institution is labelled as such; every other
// date is the family's own reminder and never shown as an official deadline.
import { useState } from 'react';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { formatDate, todayIso } from '@/lib/format';
import { buildIcs, countExportable } from '@/lib/ics';
import { complete, effectiveDate, groupReminders, makeReminderSafe, reopen, replaceById, removeById, snooze, toggleTask } from '@/components/letters/reminder-logic';
import '@/components/claims/claims.css';

export default function RemindersPage() {
  const { t, locale, pick } = useI18n();
  const { state, dispatch } = useCase();
  const today = todayIso();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [said, setSaid] = useState('');
  const reminders = state.reminders || [];
  const tasks = state.tasks || [];
  const g = groupReminders(reminders, today);
  const titleOf = (id) => pick(state.plan?.results?.find((r) => r.asset_id === id)?.title) || '';
  const setR = (fn) => dispatch({ type: 'SLICE', slice: 'reminders', value: fn });
  const setT = (fn) => dispatch({ type: 'SLICE', slice: 'tasks', value: fn });
  const followUps = Object.entries(state.claims || {}).filter(([, c]) => c.followUp?.date && !c.followUp.done);

  const add = (e) => {
    e.preventDefault();
    const r = makeReminderSafe({ title: title.trim(), remind_on: date });
    if (!r) return setSaid(t('reminders.need_both'));
    setR((prev) => [...(prev || []), r]);
    setTitle('');
    setDate('');
    setSaid(t('reminders.added'));
  };
  const exportIcs = () => {
    const url = URL.createObjectURL(new Blob([buildIcs(reminders)], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viraasat-reminders.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const Row = ({ r }) => (
    <li className="card stack" style={{ '--space': '6px' }}>
      <div className="doc-text-head">
        <strong>{r.title}</strong>
        <span className={`badge${r.kind === 'institution_stated_date' ? ' warn' : ''}`}>{r.kind === 'institution_stated_date' ? t('reminders.stated') : t('reminders.family')}</span>
      </div>
      <p className="small" style={{ margin: 0 }}>
        {formatDate(effectiveDate(r), locale)}
        {r.snoozed_until ? ` · ${t('reminders.moved_from', { date: formatDate(r.remind_on, locale) })}` : ''}
        {r.as_written ? ` · ${t('reminders.as_written', { text: r.as_written })}` : ''}
      </p>
      {r.asset_id ? <p className="small muted" style={{ margin: 0 }}>{titleOf(r.asset_id)}</p> : null}
      <div className="row">
        {r.done_at ? (
          <button type="button" className="btn ghost small" onClick={() => setR((l) => replaceById(l, reopen(r)))}>
            {t('reminders.reopen')}
          </button>
        ) : (
          <>
            <button type="button" className="btn small" onClick={() => setR((l) => replaceById(l, complete(r)))}>
              {t('reminders.done')}
            </button>
            <button type="button" className="btn ghost small" onClick={() => setR((l) => replaceById(l, snooze(r, 7, today)))}>
              {t('reminders.snooze')}
            </button>
          </>
        )}
        <button type="button" className="btn ghost small" onClick={() => setR((l) => removeById(l, r.id))}>
          {t('common.remove')}
        </button>
      </div>
    </li>
  );

  return (
    <div className="narrow stack">
      <header className="stack" style={{ '--space': '6px' }}>
        <h1>{t('reminders.title')}</h1>
        <p className="muted">{t('reminders.lead')}</p>
      </header>
      <form className="card stack" onSubmit={add}>
        <h2 className="section-title">{t('reminders.add_h')}</h2>
        <label>
          {t('reminders.what')}
          <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder={t('reminders.what_hint')} />
        </label>
        <label>
          {t('reminders.when')}
          <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="submit" className="btn primary">
          {t('reminders.add')}
        </button>
        {said ? <p role="status">{said}</p> : null}
      </form>

      <section className="stack">
        <h2 className="section-title">{t('reminders.due_h', { n: g.due.length })}</h2>
        {g.due.length ? <ul className="list-plain stack">{g.due.map((r) => <Row key={r.id} r={r} />)}</ul> : <p className="muted">{t('reminders.none_due')}</p>}
      </section>
      <section className="stack">
        <h2 className="section-title">{t('reminders.upcoming_h', { n: g.upcoming.length })}</h2>
        {g.upcoming.length ? <ul className="list-plain stack">{g.upcoming.map((r) => <Row key={r.id} r={r} />)}</ul> : <p className="muted">{t('reminders.none_upcoming')}</p>}
      </section>
      {followUps.length ? (
        <section className="stack">
          <h2 className="section-title">{t('reminders.follow_h')}</h2>
          <ul className="list-plain stack">
            {followUps.map(([id, c]) => (
              <li key={id} className="card">
                <Link href={`/claims/${encodeURIComponent(id)}`}>{titleOf(id) || c.followUp.label}</Link> · {formatDate(c.followUp.date, locale)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="stack">
        <h2 className="section-title">{t('reminders.tasks_h', { n: tasks.filter((x) => x.status !== 'done').length })}</h2>
        {tasks.length === 0 ? <p className="muted">{t('reminders.no_tasks')}</p> : null}
        <ul className="list-plain stack">
          {tasks.map((task) => (
            <li key={task.id} className="row" style={{ justifyContent: 'space-between' }}>
              <label className="choice-inline">
                <input type="checkbox" checked={task.status === 'done'} onChange={() => setT((l) => replaceById(l, toggleTask(task)))} />
                <span style={task.status === 'done' ? { textDecoration: 'line-through' } : null}>{task.title}</span>
              </label>
              <button type="button" className="btn ghost small" onClick={() => setT((l) => removeById(l, task.id))}>
                {t('common.remove')}
              </button>
            </li>
          ))}
        </ul>
      </section>
      {g.done.length ? (
        <details className="card quiet">
          <summary>{t('reminders.done_h', { n: g.done.length })}</summary>
          <ul className="list-plain stack">{g.done.map((r) => <Row key={r.id} r={r} />)}</ul>
        </details>
      ) : null}
      <section className="card quiet stack">
        <h2 className="section-title">{t('reminders.calendar_h')}</h2>
        <p className="small">{t('reminders.calendar_body')}</p>
        <button type="button" className="btn" onClick={exportIcs} disabled={!countExportable(reminders)}>
          {t('reminders.calendar_export', { n: countExportable(reminders) })}
        </button>
      </section>
    </div>
  );
}
