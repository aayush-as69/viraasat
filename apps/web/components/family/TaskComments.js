'use client';
import { useEffect, useId, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { addComment, listComments } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';

export default function TaskComments({ taskId, canComment = true }) {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const id = useId();

  useEffect(() => {
    listComments(taskId).then(setItems).catch(setError);
  }, [taskId]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addComment(taskId, text.trim());
      setText('');
      setItems(await listComments(taskId));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="v-comments">
      <h4 style={{ margin: '0 0 6px' }}>{t('family.tasks.comments')}</h4>
      {items === null && !error ? <Loading /> : null}
      {items && !items.length ? <p className="small muted">{t('family.tasks.no_comments')}</p> : null}
      {items?.length ? (
        <ol>
          {items.map((c) => (
            <li key={c.id}>
              <span className="small muted">
                {c.author || t('family.members.unnamed')} · <time dateTime={c.at}>{fmt(c.at)}</time>
              </span>
              <br />
              {c.body}
            </li>
          ))}
        </ol>
      ) : null}
      <ErrorNotice error={error} />
      {canComment ? (
        <form onSubmit={send}>
          <label htmlFor={id}>{t('family.tasks.add_comment')}</label>
          <textarea id={id} value={text} maxLength={2000} rows={3} style={{ minHeight: 80 }} onChange={(e) => setText(e.target.value)} />
          <p className="hint">{t('family.tasks.comment_hint')}</p>
          <button type="submit" className="btn" disabled={busy || !text.trim()}>
            {t('family.tasks.post_comment')}
          </button>
        </form>
      ) : null}
    </div>
  );
}

export function fmt(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return iso;
  }
}
