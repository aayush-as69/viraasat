'use client';
// Citation chips. Each chip opens the shared evidence drawer for that citation id; the drawer fetches the
// published evidence from the API, so passage, locator, dates and review state come from the release,
// never from answer text.
import { useI18n } from '@/lib/i18n';
import Icon from '@/components/ui/Icon';
import { useEvidence } from '@/components/evidence/EvidenceDrawer';
import './ask.css';

/** ids: citation ids; sources (optional): full source rows from the plan, used as the drawer's first view. */
export function CitationChips({ ids, sources, releaseId, label, why }) {
  const { t, pick } = useI18n();
  const { open, drawer, current } = useEvidence(releaseId);
  const list = ids?.length ? ids : (sources || []).map((s) => s.id);
  if (!list.length) return null;
  const byId = Object.fromEntries((sources || []).map((s) => [s.id, s]));
  return (
    <div className="ask-cites">
      <p className="small muted" style={{ margin: '0 0 6px' }}>
        {label || t('ask.cites.label')}
      </p>
      <ul className="ask-chip-row list-plain">
        {list.map((id) => {
          const s = byId[id];
          return (
            <li key={id}>
              <button
                type="button"
                className="ask-chip"
                aria-haspopup="dialog"
                aria-expanded={current?.source?.id === id}
                onClick={() => open(s || { id }, why)}
              >
                <Icon name="sources" size={18} />
                <span>{s?.title ? pick(s.title) : id}</span>
                {s?.sample ? <span className="badge sample">{t('ask.sample_label')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {drawer}
    </div>
  );
}
