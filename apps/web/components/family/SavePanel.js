'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { createWorkspace, listWorkspaces, migrationBody, migrationPreview, moveCase, newIdempotencyKey } from '@/lib/workspace';
import { EmptyState, ErrorNotice, Loading } from '@/components/ui/Shell';
import AuthForms from './AuthForms';
import MigrationPreview from './MigrationPreview';
import { useAccount } from './useAccount';

export default function SavePanel() {
  const { t } = useI18n();
  const { state, dispatch } = useCase();
  const { user, loading, refresh } = useAccount();
  const preview = useMemo(() => migrationPreview(state), [state]);
  const [workspaces, setWorkspaces] = useState(null);
  const [target, setTarget] = useState('new');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  // One key per preview: pressing the button again after a lost connection cannot create a second case.
  const idem = useRef(null);
  const createdWs = useRef(null);

  useEffect(() => {
    idem.current = newIdempotencyKey();
  }, [state.facts, state.statuses]);

  useEffect(() => {
    if (!user) return;
    listWorkspaces()
      .then((ws) => {
        const mine = ws.filter((w) => w.role === 'owner' || w.role === 'coordinator');
        setWorkspaces(mine);
        if (mine.length) setTarget(mine[0].id);
      })
      .catch(setError);
  }, [user]);

  async function move() {
    setBusy(true);
    setError(null);
    try {
      let ws;
      if (target === 'new') {
        ws = createdWs.current || (await createWorkspace(name.trim() || t('family.save.default_ws')));
        createdWs.current = ws;
      } else {
        ws = workspaces.find((w) => w.id === target);
      }
      const r = await moveCase(ws.id, migrationBody(state, title.trim()), idem.current);
      dispatch({ type: 'SLICE', slice: 'workspace', value: { id: ws.id, name: ws.name, role: ws.role || 'owner', caseId: r.case.id, revision: r.case.revision } });
      dispatch({ type: 'SLICE', slice: 'save', value: 'workspace' });
      setDone({ ws, caseId: r.case.id });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!state.facts) {
    return (
      <div className="narrow stack">
        <h1>{t('family.save.title')}</h1>
        <EmptyState>{t('family.save.nothing')}</EmptyState>
        <div className="row">
          <Link className="btn primary" href="/start">{t('family.save.start')}</Link>
          <Link className="btn" href="/family">{t('family.save.open_family')}</Link>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="narrow stack">
        <h1>{t('family.save.done_title')}</h1>
        <p className="notice" role="status">{t('family.save.done_body', { name: done.ws.name })}</p>
        <p>{t('family.save.done_files')}</p>
        <div className="row">
          <Link className="btn primary" href="/family">{t('family.save.invite_next')}</Link>
          <Link className="btn" href="/home">{t('nav.home')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="narrow stack">
      <h1>{t('family.save.title')}</h1>
      <p className="muted">{t('family.save.lead')}</p>
      {state.workspace?.caseId ? <p className="notice warn">{t('family.save.already', { name: state.workspace.name || '' })}</p> : null}
      <section className="card stack" aria-labelledby="mv-h">
        <h2 id="mv-h">{t('family.save.what_moves')}</h2>
        <MigrationPreview preview={preview} />
      </section>
      {loading ? (
        <Loading />
      ) : !user ? (
        <AuthForms intro={t('family.save.signin_first')} initial="register" onDone={refresh} />
      ) : (
        <section className="card stack" aria-labelledby="where-h">
          <h2 id="where-h">{t('family.save.where')}</h2>
          {workspaces === null && !error ? <Loading /> : null}
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="sr-only">{t('family.save.where')}</legend>
            <ul className="list-plain">
              <li>
                <label className="v-check">
                  <input type="radio" name="ws" value="new" checked={target === 'new'} onChange={() => setTarget('new')} />
                  <span>{t('family.save.new_ws')}</span>
                </label>
              </li>
              {(workspaces || []).map((w) => (
                <li key={w.id}>
                  <label className="v-check">
                    <input type="radio" name="ws" value={w.id} checked={target === w.id} onChange={() => setTarget(w.id)} />
                    <span>
                      {w.name} <span className="badge">{t(`family.role.${w.role}`)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          {target === 'new' ? (
            <div className="field">
              <label htmlFor="ws-name">{t('family.save.ws_name')}</label>
              <input id="ws-name" type="text" maxLength={80} value={name} placeholder={t('family.save.default_ws')} onChange={(e) => setName(e.target.value)} />
              <p className="hint">{t('family.save.ws_name_hint')}</p>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="case-title">
              {t('family.save.case_title')} <span className="muted small">({t('common.optional')})</span>
            </label>
            <input id="case-title" type="text" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
            <p className="hint">{t('family.save.case_title_hint')}</p>
          </div>
          <ErrorNotice error={error} onRetry={error ? move : undefined} />
          <button type="button" className="btn primary block" onClick={move} disabled={busy} aria-busy={busy || undefined}>
            {busy ? t('common.loading') : t('family.save.move')}
          </button>
        </section>
      )}
    </div>
  );
}
