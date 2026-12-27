'use client';
// Expiring, single-use invitations. The link is shown once; the person shares it themselves. Viraasat never sends it.
import { useEffect, useId, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { createInvite, invitableRoles, revokeInvite } from '@/lib/workspace';
import { ErrorNotice } from '@/components/ui/Shell';
import { fmt } from './TaskComments';

export default function InvitePanel({ wid, myRole, tasks = [], presetTaskId, onPresetUsed }) {
  const { t } = useI18n();
  const roles = invitableRoles(myRole);
  const [role, setRole] = useState(roles[0] || 'helper');
  const [taskId, setTaskId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [link, setLink] = useState(null);
  const [copied, setCopied] = useState(false);
  const [made, setMade] = useState([]);
  const ids = { role: useId(), task: useId() };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (presetTaskId) {
      setRole('helper');
      setTaskId(presetTaskId);
      onPresetUsed?.();
    }
  }, [presetTaskId, onPresetUsed]);

  if (!roles.length) return <p className="small muted">{t('family.invite.not_allowed')}</p>;

  async function make(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const r = await createInvite(wid, role, role === 'helper' && taskId ? taskId : null);
      setLink(r.link);
      setMade((m) => [{ ...r.invitation, task: tasks.find((x) => x.id === taskId)?.title || '', state: 'open' }, ...m]);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      setError({ code: 'copy', status: 0, message: '' });
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t('family.invite.share_title'), text: t('family.invite.share_text'), url: link });
    } catch {
      /* the person closed the share sheet */
    }
  }

  async function cancel(inv) {
    setError(null);
    try {
      await revokeInvite(wid, inv.id);
      setMade((m) => m.map((x) => (x.id === inv.id ? { ...x, state: 'cancelled' } : x)));
      if (made[0]?.id === inv.id) setLink(null);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="stack">
      <form onSubmit={make} className="v-form-grid">
        <div>
          <label htmlFor={ids.role}>{t('family.invite.role')}</label>
          <select id={ids.role} value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {t(`family.role.${r}`)}
              </option>
            ))}
          </select>
          <p className="hint">{t(`family.role.${role}_desc`)}</p>
        </div>
        {role === 'helper' ? (
          <div>
            <label htmlFor={ids.task}>{t('family.invite.task')}</label>
            <select id={ids.task} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">{t('family.invite.no_task')}</option>
              {tasks
                .filter((x) => x.status !== 'done')
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
            <p className="hint">{t('family.invite.task_hint')}</p>
          </div>
        ) : null}
        <div className="full">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? t('common.loading') : t('family.invite.create')}
          </button>
        </div>
      </form>
      {error ? (
        error.code === 'copy' ? (
          <p className="notice warn" role="alert">{t('family.invite.copy_failed')}</p>
        ) : (
          <ErrorNotice error={error} />
        )
      ) : null}
      {link ? (
        <div className="v-link-box" role="region" aria-label={t('family.invite.link_region')}>
          <p style={{ margin: 0 }}>
            <strong>{t('family.invite.link_once')}</strong>
          </p>
          <code>{link}</code>
          <div className="row">
            <button type="button" className="btn primary" onClick={copy}>
              {copied ? t('common.copied') : t('family.invite.copy')}
            </button>
            {canShare ? (
              <button type="button" className="btn" onClick={share}>
                {t('family.invite.share')}
              </button>
            ) : null}
            <button type="button" className="btn ghost" onClick={() => setLink(null)}>
              {t('family.invite.hide')}
            </button>
          </div>
          <p className="small" style={{ margin: 0 }} role="status" aria-live="polite">
            {copied ? t('family.invite.copied_note') : ''}
          </p>
          <ul className="small" style={{ margin: 0, paddingLeft: '1.2em' }}>
            <li>{t('family.invite.rule_once')}</li>
            <li>{t('family.invite.rule_expiry', { when: fmt(made[0]?.expires_at) })}</li>
            <li>{t('family.invite.rule_send')}</li>
          </ul>
        </div>
      ) : null}
      {made.length ? (
        <div>
          <h3>{t('family.invite.made_h')}</h3>
          <p className="small muted">{t('family.invite.made_note')}</p>
          <ul className="list-plain">
            {made.map((inv) => (
              <li key={inv.id} className="v-member">
                <header>
                  <span>
                    {t(`family.role.${inv.role}`)}
                    {inv.task ? ` · ${inv.task}` : ''}
                  </span>
                  <span className={`badge ${inv.state === 'cancelled' ? '' : 'info'}`}>
                    {inv.state === 'cancelled' ? t('family.invite.cancelled') : t('family.invite.expires', { when: fmt(inv.expires_at) })}
                  </span>
                </header>
                {inv.state !== 'cancelled' ? (
                  <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => cancel(inv)}>
                    {t('family.invite.cancel')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
