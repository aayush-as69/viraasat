'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { activity, activityKey } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import { fmt } from './TaskComments';

export default function ActivityPanel({ wid, refreshKey }) {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    setError(null);
    activity(wid).then(setRows).catch(setError);
  }, [wid, refreshKey]);

  if (error) return <ErrorNotice error={error} onRetry={() => activity(wid).then(setRows).catch(setError)} />;
  if (!rows) return <Loading />;
  if (!rows.length) return <p className="muted">{t('common.none_yet')}</p>;
  const shown = all ? rows : rows.slice(0, 12);
  return (
    <div>
      <p className="small muted">{t('family.activity.note')}</p>
      <ol className="v-activity">
        {shown.map((r, i) => (
          <li key={`${r.at}-${i}`}>
            <time dateTime={r.at}>{fmt(r.at)}</time>
            <span>
              <strong>{r.actor || t('family.members.unnamed')}</strong> · {t(activityKey(r.action))}
            </span>
          </li>
        ))}
      </ol>
      {rows.length > 12 ? (
        <button type="button" className="btn ghost" onClick={() => setAll((a) => !a)} aria-expanded={all}>
          {all ? t('family.activity.fewer') : t('family.activity.more', { n: rows.length })}
        </button>
      ) : null}
    </div>
  );
}
