'use client';
// For items with no reviewed procedure: the family's own list of steps and contacts. Nothing here is advice.
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';

export default function ManualTracker({ assetId, emphasise = false }) {
  const { t } = useI18n();
  const { state, dispatch } = useCase();
  const claim = state.claims[assetId] || { stage: 'preparing', events: [] };
  const items = claim.manualItems || [];
  const [text, setText] = useState('');
  const [contact, setContact] = useState(claim.manualContact || '');
  const save = (list) => dispatch({ type: 'CLAIM_PATCH', assetId, patch: { manualItems: list } });
  const add = (e) => {
    e.preventDefault();
    const v = text.trim().slice(0, 140);
    if (!v) return;
    save([...items, { id: `m${Date.now().toString(36)}`, text: v, done: false }]);
    setText('');
  };
  if (!emphasise && items.length === 0 && !claim.manualContact) {
    return (
      <details className="card quiet">
        <summary>{t('claims.manual.open')}</summary>
        {body()}
      </details>
    );
  }
  return (
    <section className="card stack" aria-labelledby={`manual-${assetId}`}>
      <h2 id={`manual-${assetId}`} className="section-title">
        {t('claims.manual.title')}
      </h2>
      {body()}
    </section>
  );

  function body() {
    return (
      <div className="stack">
        <p className="small muted">{t('claims.manual.lead')}</p>
        <label>
          {t('claims.manual.contact')}
          <input value={contact} maxLength={80} onChange={(e) => setContact(e.target.value)} onBlur={() => dispatch({ type: 'CLAIM_PATCH', assetId, patch: { manualContact: contact.trim() } })} placeholder={t('claims.manual.contact_hint')} />
        </label>
        <ul className="list-plain">
          {items.map((it) => (
            <li key={it.id} className="row" style={{ justifyContent: 'space-between' }}>
              <label className="choice-inline">
                <input type="checkbox" checked={it.done} onChange={() => save(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} />
                <span style={it.done ? { textDecoration: 'line-through' } : null}>{it.text}</span>
              </label>
              <button type="button" className="btn ghost small" onClick={() => save(items.filter((x) => x.id !== it.id))} aria-label={t('claims.manual.remove', { item: it.text })}>
                {t('common.remove')}
              </button>
            </li>
          ))}
        </ul>
        <form className="row" onSubmit={add}>
          <label className="sr-only" htmlFor={`manual-add-${assetId}`}>
            {t('claims.manual.add_label')}
          </label>
          <input id={`manual-add-${assetId}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('claims.manual.add_hint')} />
          <button type="submit" className="btn">
            {t('common.add')}
          </button>
        </form>
      </div>
    );
  }
}
