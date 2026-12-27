'use client';
// Task assignment with family-chosen dates and comments. Viewers see tasks read-only.
import { useId, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { createTask, patchTask } from '@/lib/workspace';
import { ErrorNotice } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import TaskComments, { fmtDate } from './TaskComments';

export default function TasksPanel({ caseId, myRole, members = [], docOptions = [], tasks, reload, onInviteForTask, today }) {
  const { t } = useI18n();
  const manage = myRole === 'owner' || myRole === 'coordinator';
  const canComment = myRole !== 'viewer';
  const [form, setForm] = useState({ title: '', detail: '', assignee: '', doc: '', due: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [said, setSaid] = useState('');
  const [open, setOpen] = useState({});
  const ids = { title: useId(), detail: useId(), who: useId(), doc: useId(), due: useId() };
  const active = members.filter((m) => !m.revoked);
  const nameOf = (mid) => {
    const m = members.find((x) => x.id === mid);
    return m ? m.display_name || t('family.members.unnamed') : null;
  };

  async function add(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createTask(caseId, {
        title: form.title.trim(),
        detail: form.detail.trim(),
        assignee_member_id: form.assignee || null,
        document_key: form.doc || null,
        due_on: form.due || null,
      });
      setForm({ title: '', detail: '', assignee: '', doc: '', due: '' });
      setSaid(t('family.tasks.added'));
      await reload();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function patch(task, body, message) {
    setError(null);
    try {
      await patchTask(task.id, body, task.version);
      setSaid(message);
      await reload();
    } catch (err) {
      if (err.status === 409) {
        setSaid(t('family.helper.changed'));
        await reload();
      } else setError(err);
    }
  }

  const chooseDoc = (key) => {
    const opt = docOptions.find((d) => d.key === key);
    setForm((f) => ({ ...f, doc: key, title: f.title || (opt ? t('family.tasks.find_title', { doc: opt.label }) : f.title) }));
  };

  return (
    <div className="stack">
      <div role="status" aria-live="polite">
        {said ? <p className="notice">{said}</p> : null}
      </div>
      <ErrorNotice error={error} />
      {manage ? (
        <form onSubmit={add} className="card quiet v-form-grid" aria-labelledby="new-task-h">
          <h3 id="new-task-h" className="full" style={{ margin: 0 }}>{t('family.tasks.new')}</h3>
          <div className="full">
            <label htmlFor={ids.doc}>{t('family.tasks.doc')}</label>
            <select id={ids.doc} value={form.doc} onChange={(e) => chooseDoc(e.target.value)}>
              <option value="">{t('family.tasks.no_doc')}</option>
              {docOptions.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
            <p className="hint">{t('family.tasks.doc_hint')}</p>
          </div>
          <div className="full">
            <label htmlFor={ids.title}>{t('family.tasks.title')}</label>
            <input id={ids.title} type="text" required maxLength={160} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            <p className="hint">{t('family.tasks.title_hint')}</p>
          </div>
          <div className="full">
            <label htmlFor={ids.detail}>
              {t('family.tasks.detail')} <span className="muted small">({t('common.optional')})</span>
            </label>
            <textarea id={ids.detail} rows={3} style={{ minHeight: 80 }} maxLength={2000} value={form.detail} onChange={(e) => setForm((f) => ({ ...f, detail: e.target.value }))} />
          </div>
          <div>
            <label htmlFor={ids.who}>{t('family.tasks.assignee')}</label>
            <select id={ids.who} value={form.assignee} onChange={(e) => setForm((f) => ({ ...f, assignee: e.target.value }))}>
              <option value="">{t('family.tasks.unassigned')}</option>
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {(m.display_name || t('family.members.unnamed')) + ' · ' + t(`family.role.${m.role}`)}
                </option>
              ))}
            </select>
            <p className="hint">{t('family.tasks.assignee_hint')}</p>
          </div>
          <div>
            <label htmlFor={ids.due}>
              {t('family.tasks.due_on')} <span className="muted small">({t('common.optional')})</span>
            </label>
            <input id={ids.due} type="date" min={today || undefined} value={form.due} onChange={(e) => setForm((f) => ({ ...f, due: e.target.value }))} />
            <p className="hint">{t('family.tasks.due_label')}</p>
          </div>
          <div className="full">
            <button type="submit" className="btn primary" disabled={busy || !form.title.trim()}>
              {busy ? t('common.loading') : t('family.tasks.add')}
            </button>
          </div>
        </form>
      ) : null}
      {tasks && !tasks.length ? <p className="muted">{t('family.tasks.none')}</p> : null}
      <ul className="list-plain">
        {(tasks || []).map((task) => {
          const who = nameOf(task.assignee_member_id);
          const docLabel = docOptions.find((d) => d.key === task.document_key)?.label;
          return (
            <li key={task.id} className={`v-task ${task.status === 'done' ? 'done' : ''}`}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3>{task.title}</h3>
                <span className={`badge ${task.status === 'done' ? 'ok' : ''}`}>
                  {task.status === 'done' ? t('family.tasks.status_done') : t('family.tasks.status_open')}
                </span>
              </div>
              {task.detail ? <p style={{ margin: '0 0 6px' }}>{task.detail}</p> : null}
              <p className="small" style={{ margin: '0 0 4px' }}>
                <Icon name="people" size={18} /> {who ? t('family.tasks.assigned_to', { who }) : t('family.tasks.unassigned')}
              </p>
              {docLabel ? (
                <p className="small" style={{ margin: '0 0 4px' }}>
                  <Icon name="document" size={18} /> {docLabel}
                </p>
              ) : null}
              {task.due_on ? (
                <p className="v-due">
                  <Icon name="calendar" size={18} /> {t('family.tasks.due', { date: fmtDate(task.due_on) })} · {t('family.tasks.due_label')}
                </p>
              ) : null}
              {manage ? (
                <div className="row" style={{ marginTop: 8 }}>
                  {task.status === 'done' ? (
                    <button type="button" className="btn" onClick={() => patch(task, { status: 'open' }, t('family.tasks.reopened'))}>
                      {t('family.tasks.reopen')}
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn" onClick={() => patch(task, { status: 'done' }, t('family.tasks.marked_done'))}>
                        <Icon name="check" size={18} /> {t('family.tasks.mark_done')}
                      </button>
                      {onInviteForTask ? (
                        <button type="button" className="btn" onClick={() => onInviteForTask(task.id)}>
                          {t('family.tasks.invite_for')}
                        </button>
                      ) : null}
                    </>
                  )}
                  <label className="sr-only" htmlFor={`re-${task.id}`}>
                    {t('family.tasks.reassign')}
                  </label>
                  <select
                    id={`re-${task.id}`}
                    style={{ width: 'auto', flex: '1 1 180px' }}
                    value={task.assignee_member_id || ''}
                    onChange={(e) => e.target.value && patch(task, { assignee_member_id: e.target.value }, t('family.tasks.reassigned'))}
                  >
                    <option value="" disabled={!!task.assignee_member_id}>
                      {t('family.tasks.unassigned')}
                    </option>
                    {active.map((m) => (
                      <option key={m.id} value={m.id}>
                        {t('family.tasks.assign_option', { who: m.display_name || t('family.members.unnamed') })}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <button type="button" className="btn ghost" aria-expanded={!!open[task.id]} onClick={() => setOpen((o) => ({ ...o, [task.id]: !o[task.id] }))}>
                {open[task.id] ? t('family.tasks.hide_comments') : t('family.tasks.show_comments')}
              </button>
              {open[task.id] ? <TaskComments taskId={task.id} canComment={canComment} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
