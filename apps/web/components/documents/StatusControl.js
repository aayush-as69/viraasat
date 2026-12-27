'use client';
import { useId } from 'react';
import { useI18n } from '@/lib/i18n';
import Icon from '@/components/ui/Icon';
import { DOC_STATES, statusLabel } from './labels';

/** Quick "on paper" / "missing" buttons plus every other status. Records the family's preparation only. */
export default function StatusControl({ value = 'missing', itemName, onChange, compact = false }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className={`doc-status ${compact ? 'compact' : ''}`}>
      {!compact ? (
        <div className="row doc-quick" role="group" aria-label={t('documents.status.quick_label', { name: itemName })}>
          <button type="button" className="btn doc-quick-btn" aria-pressed={value === 'have_paper'} onClick={() => onChange('have_paper')}>
            <Icon name="check" size={20} />
            {t('documents.status.have_paper')}
          </button>
          <button type="button" className="btn doc-quick-btn" aria-pressed={value === 'missing'} onClick={() => onChange('missing')}>
            <Icon name="question" size={20} />
            {t('documents.status.missing')}
          </button>
        </div>
      ) : null}
      <div className="doc-status-select">
        <label htmlFor={id} className={compact ? 'sr-only' : 'small'}>
          {t('documents.status.label_for', { name: itemName })}
        </label>
        <select id={id} value={DOC_STATES.includes(value) ? value : 'missing'} onChange={(e) => onChange(e.target.value)}>
          {DOC_STATES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(t, s)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
