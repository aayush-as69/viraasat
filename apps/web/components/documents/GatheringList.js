'use client';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { setShared, useVault } from '@/lib/vault-client';
import Icon from '@/components/ui/Icon';
import StatusControl from './StatusControl';
import { claimTitle, concernsLabel, formLabel, groupLabel, groupTone, iconFor, statusLabel, statusTone } from './labels';

function setLetter(i) {
  return String.fromCharCode(65 + i);
}

export function useStatusSetter(announce) {
  const { dispatch } = useCase();
  const { t } = useI18n();
  return (item, s) => {
    dispatch({ type: 'SET_STATUS', key: item.key, status: { state: s, at: new Date().toISOString() } });
    announce?.(t('documents.status.announce', { name: item.nameText, status: statusLabel(t, s) }));
  };
}

export function AttachButton({ item, label }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn ghost doc-attach"
      onClick={() => {
        setShared({ pendingLink: { key: item.key, name: item.nameText } });
        router.push('/documents/vault');
      }}
    >
      <Icon name="plus" size={18} />
      {label || t('documents.attach_optional')}
    </button>
  );
}

export function LinkedFiles({ itemKey }) {
  const { t } = useI18n();
  const { vault, status } = useVault();
  if (status !== 'unlocked') return null;
  const files = vault.filesFor(itemKey);
  if (!files.length) return null;
  return (
    <p className="small doc-linked">
      <Icon name="lock" size={16} /> {t('documents.linked_files', { n: files.length })}: {files.map((f) => f.name).join(', ')}
    </p>
  );
}

function Uses({ item, gathering, plan }) {
  const { t, pick } = useI18n();
  return (
    <ul className="doc-uses">
      {item.uses.map((u, i) => (
        <li key={`${u.asset_id}-${u.group_id}-${i}`} className={`doc-use ${groupTone(u.group_type, u.group_state)}`}>
          <strong>{claimTitle(pick, gathering, plan, u.asset_id)}</strong>
          <span className="doc-use-meta">
            {groupLabel(t, u.group_type, u.group_state)}
            {u.alternative_set !== null && u.alternative_set !== undefined ? ` · ${t('documents.set_n', { n: setLetter(u.alternative_set) })}` : ''}
            {' · '}
            {formLabel(t, u.form)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ItemBadges({ item }) {
  const { t } = useI18n();
  const maybeOnly = item.uses.every((u) => u.group_state === 'may_be_needed');
  return (
    <span className="row doc-badges">
      <span className={`badge ${statusTone(item.status)}`}>{statusLabel(t, item.status)}</span>
      {item.claim_count > 1 ? <span className="badge info">{t('documents.helps_n', { n: item.claim_count })}</span> : null}
      {item.optional_everywhere ? <span className="badge">{t('documents.optional_badge')}</span> : null}
      {maybeOnly ? <span className="badge warn">{t('documents.maybe_badge')}</span> : null}
    </span>
  );
}

/** The combined list across claims, in picture-first or full-text form. */
export default function GatheringList({ gathering, view, announce }) {
  const { t, pick } = useI18n();
  const ctx = useI18n();
  const { state } = useCase();
  const setStatus = useStatusSetter(announce);
  const items = gathering.items.map((it) => ({ ...it, nameText: pick(it.name) }));
  if (!items.length) return null;

  if (view === 'picture') {
    return (
      <ul className="doc-tiles list-plain" aria-label={t('documents.list_label')}>
        {items.map((item) => (
          <li key={item.key} className={`doc-tile card status-${item.status}`}>
            <div className="doc-tile-head">
              <span className="doc-tile-icon" aria-hidden="true">
                <Icon name={item.status === 'have_paper' || item.status === 'attached' ? 'check' : iconFor(item)} size={30} />
              </span>
              <div>
                <h3 className="doc-tile-name">{item.nameText}</h3>
                <p className="small muted doc-concerns">{concernsLabel(ctx, state.facts, state.plan, item)}</p>
              </div>
            </div>
            <ItemBadges item={item} />
            <StatusControl value={item.status} itemName={item.nameText} onChange={(s) => setStatus(item, s)} />
            <details className="doc-more">
              <summary>{t('documents.where_used')}</summary>
              <Uses item={item} gathering={gathering} plan={state.plan} />
            </details>
            <LinkedFiles itemKey={item.key} />
            <AttachButton item={item} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ol className="doc-textlist list-plain" aria-label={t('documents.list_label')}>
      {items.map((item) => (
        <li key={item.key} className="card doc-textitem">
          <div className="doc-text-head">
            <h3>{item.nameText}</h3>
            <ItemBadges item={item} />
          </div>
          <dl className="kv small">
            <dt>{t('documents.concerns_label')}</dt>
            <dd>{concernsLabel(ctx, state.facts, state.plan, item)}</dd>
            <dt>{t('documents.used_for')}</dt>
            <dd>
              <Uses item={item} gathering={gathering} plan={state.plan} />
            </dd>
          </dl>
          <StatusControl compact value={item.status} itemName={item.nameText} onChange={(s) => setStatus(item, s)} />
          <LinkedFiles itemKey={item.key} />
          <AttachButton item={item} />
        </li>
      ))}
    </ol>
  );
}
