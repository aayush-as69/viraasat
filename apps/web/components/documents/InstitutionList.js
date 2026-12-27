'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import StatusControl from './StatusControl';
import { AttachButton, LinkedFiles, useStatusSetter } from './GatheringList';
import { concernsLabel, formLabel, groupLabel, groupTone, institutionName, statusLabel, statusTone } from './labels';

function Item({ it, view, setStatus }) {
  const ctx = useI18n();
  const { t, pick } = ctx;
  const { state } = useCase();
  const status = state.statuses[it.key]?.state || 'missing';
  const item = { ...it, nameText: pick(it.name), status };
  return (
    <li className="doc-group-item">
      <div className="doc-group-item-head">
        <strong>{item.nameText}</strong>
        <span className={`badge ${statusTone(status)}`}>{statusLabel(t, status)}</span>
      </div>
      <p className="small muted" style={{ margin: '2px 0 6px' }}>
        {concernsLabel(ctx, state.facts, state.plan, item)} · {formLabel(t, it.form)}
      </p>
      {it.note ? <p className="small">{pick(it.note)}</p> : null}
      <StatusControl compact={view === 'text'} value={status} itemName={item.nameText} onChange={(s) => setStatus(item, s)} />
      <LinkedFiles itemKey={item.key} />
      <AttachButton item={item} />
    </li>
  );
}

/** Each claim's checklist exactly as the engine grouped it, with the engine's per-claim progress. */
export default function InstitutionList({ gathering, view, announce }) {
  const { t, pick } = useI18n();
  const { state } = useCase();
  const setStatus = useStatusSetter(announce);
  const results = state.plan?.results || [];
  const byInstitution = new Map();
  for (const r of results) {
    if (!byInstitution.has(r.institution_id)) byInstitution.set(r.institution_id, []);
    byInstitution.get(r.institution_id).push(r);
  }
  return (
    <div className="stack">
      {[...byInstitution.entries()].map(([inst, rs]) => (
        <section key={inst} className="card doc-inst" aria-labelledby={`inst-${inst}`}>
          <h2 id={`inst-${inst}`}>{institutionName(state.facts, state.plan, inst)}</h2>
          {rs.map((r) => {
            const prog = gathering?.claims?.find((c) => c.asset_id === r.asset_id);
            const remaining = prog ? Math.max(0, prog.required - prog.prepared) : null;
            return (
              <div key={r.asset_id} className="doc-claim">
                <h3>{pick(r.title)}</h3>
                {prog && prog.required > 0 ? (
                  <p className="doc-progress">
                    <span>{t('documents.claim_progress', { prepared: prog.prepared, required: prog.required })}</span>
                    {remaining ? <span className="muted"> · {t('documents.claim_remaining', { n: remaining })}</span> : <span className="muted"> · {t('documents.claim_all_prepared')}</span>}
                  </p>
                ) : null}
                {prog?.has_pending_conditions ? <p className="small notice warn">{t('documents.pending_conditions')}</p> : null}
                {!r.checklist?.length ? (
                  <div className="notice small">
                    <p style={{ margin: 0 }}>{t('documents.no_list_yet')}</p>
                    {r.next_action ? <p style={{ margin: '6px 0 0' }}>{pick(r.next_action)}</p> : null}
                    {r.questions_for_family?.length ? (
                      <ul className="small">
                        {r.questions_for_family.map((q, i) => (
                          <li key={i}>{pick(q.text)}</li>
                        ))}
                      </ul>
                    ) : null}
                    <Link href="/home" className="btn" style={{ marginTop: 8 }}>
                      {t('documents.answer_questions')}
                    </Link>
                  </div>
                ) : null}
                {(r.checklist || [])
                  .filter((g) => g.state !== 'not_needed')
                  .map((g) => (
                    <div key={g.group_id} className={`doc-group ${groupTone(g.type, g.state)}`}>
                      <p className="doc-group-label">
                        {g.label ? <strong>{pick(g.label)} · </strong> : null}
                        <span>{groupLabel(t, g.type, g.state)}</span>
                      </p>
                      {g.sets.map((set, si) => (
                        <div key={si} className={g.sets.length > 1 ? 'doc-altset' : ''}>
                          {g.sets.length > 1 ? (
                            <p className="doc-altset-label">
                              {si > 0 ? <span className="doc-or">{t('documents.or')}</span> : null}
                              {t('documents.set_n', { n: String.fromCharCode(65 + si) })}
                            </p>
                          ) : null}
                          <ul className="list-plain">
                            {set.map((it) => (
                              <Item key={it.key} it={it} view={view} setStatus={setStatus} />
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
