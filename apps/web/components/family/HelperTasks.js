'use client';
// What a helper sees: only the tasks assigned to them. No balances, institutions or documents.
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { getTask, listCases, listTasks, patchTask } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import TaskComments, { fmtDate } from './TaskComments';
import { useDocNames } from './useDocNames';

export default function HelperTasks({ workspaceId, canComment = true }) {
  const { t } = useI18n();
  const nameOf = useDocNames();
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState(null);
  const [ended, setEnded] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [open, setOpen] = useState({});
  const [said, setSaid] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const cases = await listCases(workspaceId);
      const all = [];
      for (const c of cases) {
        for (const task of await listTasks(c.id)) {
          let detail = task;
          if (task.document_key) {
            try {
              detail = { ...task, ...(await getTask(task.id)) };
            } catch {
              /* keep the list entry */
            }
          }
          all.push(detail);
        }
      }
      setTasks(all);
    } catch (e) {
      if (e.status === 404 || e.status === 401) setEnded(true);
      else setError(e);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function complete(task, found) {
    setBusyId(task.id);
    setError(null);
    try {
      const body = found ? { document_found: true, status: 'done' } : { status: 'done' };
      const next = await patchTask(task.id, body, task.version);
      setTasks((list) => list.map((x) => (x.id === task.id ? { ...x, ...next } : x)));
      setSaid(found ? t('family.helper.found_done') : t('family.helper.done'));
    } catch (e) {
      if (e.status === 404) setEnded(true);
      else if (e.status === 409) {
        setSaid(t('family.helper.changed'));
        load();
      } else setError(e);
    } finally {
      setBusyId(null);
    }
  }

  if (ended) {
    return (
      <div className="notice warn" role="alert">
        <p style={{ margin: 0 }}>{t('family.helper.ended')}</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <p className="notice small">{t('family.helper.scope_note')}</p>
      <div role="status" aria-live="polite">
        {said ? <p className="notice">{said}</p> : null}
      </div>
      <ErrorNotice error={error} onRetry={load} />
      {tasks === null && !error ? <Loading /> : null}
      {tasks && !tasks.length ? <p className="muted">{t('family.helper.none')}</p> : null}
      <ul className="list-plain">
        {(tasks || []).map((task) => (
          <li key={task.id} className={`v-task ${task.status === 'done' ? 'done' : ''}`}>
            <h3>{task.title}</h3>
            {task.detail ? <p style={{ margin: '0 0 6px' }}>{task.detail}</p> : null}
            {task.document ? (
              <p className="small" style={{ margin: '0 0 6px' }}>
                <Icon name="document" size={18} /> {nameOf(task.document.type)} ·{' '}
                {task.document.about === 'the person who died' ? t('family.helper.about_deceased') : t('family.helper.about_family')}
              </p>
            ) : null}
            {task.due_on ? (
              <p className="v-due">
                <Icon name="calendar" size={18} /> {t('family.tasks.due', { date: fmtDate(task.due_on) })} · {t('family.tasks.due_label')}
              </p>
            ) : null}
            {task.status === 'done' ? (
              <p className="badge ok">
                <Icon name="check" size={16} /> {t('family.tasks.status_done')}
              </p>
            ) : (
              <div className="row">
                {task.document_key ? (
                  <button type="button" className="btn primary" onClick={() => complete(task, true)} disabled={busyId === task.id}>
                    <Icon name="check" size={20} /> {t('family.helper.found')}
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={() => complete(task, false)} disabled={busyId === task.id}>
                    <Icon name="check" size={20} /> {t('family.helper.mark_done')}
                  </button>
                )}
              </div>
            )}
            {task.document_key && task.status !== 'done' ? <p className="hint">{t('family.helper.found_hint')}</p> : null}
            <button
              type="button"
              className="btn ghost"
              aria-expanded={!!open[task.id]}
              onClick={() => setOpen((o) => ({ ...o, [task.id]: !o[task.id] }))}
            >
              {open[task.id] ? t('family.tasks.hide_comments') : t('family.tasks.show_comments')}
            </button>
            {open[task.id] ? <TaskComments taskId={task.id} canComment={canComment} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
