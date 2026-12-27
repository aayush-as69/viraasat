'use client';
// Members, roles and separate grants. Only the owner grants or revokes; the server checks every request.
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { GRANT_SCOPES, addGrant, grantSummary, revokeGrant, revokeMember } from '@/lib/workspace';
import { ErrorNotice } from '@/components/ui/Shell';
import ConfirmDialog from './ConfirmDialog';
import { useDocNames } from './useDocNames';

export default function MembersPanel({ wid, myRole, members, reload, files = [], claims = [] }) {
  const { t } = useI18n();
  const nameOf = useDocNames();
  const isOwner = myRole === 'owner';
  const [pending, setPending] = useState(null); // {kind: 'member'|'grant', member, grant}
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [said, setSaid] = useState('');
  const [oneFile, setOneFile] = useState({});
  const [oneClaim, setOneClaim] = useState({});

  const active = members.filter((m) => !m.revoked);
  const removed = members.filter((m) => m.revoked);

  async function grant(member, scope, resource) {
    setBusy(true);
    setError(null);
    try {
      await addGrant(wid, member.id, scope, resource || null);
      setSaid(t('family.grants.added', { who: member.display_name || t('family.members.unnamed') }));
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function confirmRevoke() {
    setBusy(true);
    setError(null);
    try {
      if (pending.kind === 'member') {
        await revokeMember(wid, pending.member.id);
        setSaid(t('family.members.removed_said'));
      } else {
        await revokeGrant(wid, pending.grant.id);
        setSaid(t('family.grants.revoked_said'));
      }
      setPending(null);
      await reload();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const grantLabel = (g) => {
    if (g.scope === 'file') {
      const f = files.find((x) => x.id === g.resource_id);
      return t('family.grants.one_file', { name: f ? nameOf(f.doc_type) : '…' });
    }
    if (g.scope === 'claim') {
      const c = claims.find((x) => x.asset_id === g.resource_id);
      return t('family.grants.one_claim', { name: c?.label || g.resource_id });
    }
    return t(`family.grants.${g.scope}`);
  };

  return (
    <div className="stack">
      <div role="status" aria-live="polite">
        {said ? <p className="notice">{said}</p> : null}
      </div>
      <ErrorNotice error={error} />
      {!isOwner ? <p className="small muted">{t('family.members.owner_only')}</p> : null}
      <ul className="list-plain">
        {active.map((m) => {
          const { scopes, items } = grantSummary(m.grants);
          const all = m.grants || [];
          return (
            <li key={m.id} className="v-member">
              <header>
                <strong>{m.display_name || t('family.members.unnamed')}</strong>
                <span className="badge">{t(`family.role.${m.role}`)}</span>
              </header>
              {m.role === 'owner' ? (
                <p className="small muted" style={{ margin: '6px 0 0' }}>{t('family.members.owner_all')}</p>
              ) : (
                <>
                  <p className="small" style={{ margin: '6px 0 0' }}>{t('family.members.extra_access')}</p>
                  {all.length ? (
                    <ul className="v-chips" aria-label={t('family.grants.current')}>
                      {all.map((g) => (
                        <li key={g.id} className="v-chip">
                          {grantLabel(g)}
                          {isOwner ? (
                            <button type="button" onClick={() => setPending({ kind: 'grant', grant: g, member: m })} aria-label={t('family.grants.revoke_aria', { what: grantLabel(g) })}>
                              {t('family.grants.revoke')}
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="small muted" style={{ margin: '4px 0 0' }}>{t('family.grants.none')}</p>
                  )}
                  {isOwner ? (
                    <details style={{ marginTop: 10 }}>
                      <summary className="btn ghost" style={{ paddingLeft: 0 }}>{t('family.grants.give')}</summary>
                      <div className="stack" style={{ marginTop: 8 }}>
                        <div className="row">
                          {GRANT_SCOPES.filter((s) => !scopes.has(s)).map((s) => (
                            <button key={s} type="button" className="btn" disabled={busy} onClick={() => grant(m, s)}>
                              {t(`family.grants.give_${s}`)}
                            </button>
                          ))}
                        </div>
                        <p className="small muted" style={{ margin: 0 }}>{t('family.grants.explain')}</p>
                        {!scopes.has('files') ? (
                          <div className="row" style={{ alignItems: 'flex-end' }}>
                            <div style={{ flex: '1 1 220px' }}>
                              <label htmlFor={`f-${m.id}`}>{t('family.grants.pick_file')}</label>
                              <select id={`f-${m.id}`} value={oneFile[m.id] || ''} onChange={(e) => setOneFile((o) => ({ ...o, [m.id]: e.target.value }))}>
                                <option value="">{files.length ? t('family.grants.choose') : t('family.grants.no_files')}</option>
                                {files
                                  .filter((f) => !items.some((g) => g.scope === 'file' && g.resource_id === f.id))
                                  .map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {nameOf(f.doc_type)}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <button type="button" className="btn" disabled={busy || !oneFile[m.id]} onClick={() => grant(m, 'file', oneFile[m.id])}>
                              {t('family.grants.give_file')}
                            </button>
                          </div>
                        ) : null}
                        {!scopes.has('claims') && claims.length ? (
                          <div className="row" style={{ alignItems: 'flex-end' }}>
                            <div style={{ flex: '1 1 220px' }}>
                              <label htmlFor={`c-${m.id}`}>{t('family.grants.pick_claim')}</label>
                              <select id={`c-${m.id}`} value={oneClaim[m.id] || ''} onChange={(e) => setOneClaim((o) => ({ ...o, [m.id]: e.target.value }))}>
                                <option value="">{t('family.grants.choose')}</option>
                                {claims
                                  .filter((c) => !items.some((g) => g.scope === 'claim' && g.resource_id === c.asset_id))
                                  .map((c) => (
                                    <option key={c.asset_id} value={c.asset_id}>
                                      {c.label}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <button type="button" className="btn" disabled={busy || !oneClaim[m.id]} onClick={() => grant(m, 'claim', oneClaim[m.id])}>
                              {t('family.grants.give_claim')}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  ) : null}
                  {isOwner ? (
                    <div style={{ marginTop: 10 }}>
                      <button type="button" className="btn danger" onClick={() => setPending({ kind: 'member', member: m })}>
                        {t('family.members.remove')}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {removed.length ? (
        <details>
          <summary className="btn ghost" style={{ paddingLeft: 0 }}>{t('family.members.removed_list', { n: removed.length })}</summary>
          <ul>
            {removed.map((m) => (
              <li key={m.id}>
                {m.display_name || t('family.members.unnamed')} · {t(`family.role.${m.role}`)} · {t('family.members.removed')}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <ConfirmDialog
        open={!!pending}
        danger
        busy={busy}
        title={pending?.kind === 'member' ? t('family.members.remove_title', { who: pending?.member?.display_name || t('family.members.unnamed') }) : t('family.grants.revoke_title')}
        confirmLabel={pending?.kind === 'member' ? t('family.members.remove_confirm') : t('family.grants.revoke_confirm')}
        onCancel={() => setPending(null)}
        onConfirm={confirmRevoke}
      >
        <p>{pending?.kind === 'member' ? t('family.members.remove_body') : t('family.grants.revoke_body', { what: pending?.grant ? grantLabel(pending.grant) : '' })}</p>
        <p className="notice warn">{t('family.revoke.limits')}</p>
      </ConfirmDialog>
    </div>
  );
}
