'use client';
// Family access: members and roles, invitations, tasks, grants, revocation and the activity log.
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { deleteWorkspace, getCase, listCases, listDocuments, listMembers, listTasks, listWorkspaces, planDocumentKeys, roleDefaults } from '@/lib/workspace';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import Icon from '@/components/ui/Icon';
import ActivityPanel from './ActivityPanel';
import AuthForms from './AuthForms';
import ConfirmDialog from './ConfirmDialog';
import HelperTasks from './HelperTasks';
import InvitePanel from './InvitePanel';
import MembersPanel from './MembersPanel';
import RoleGuide from './RoleGuide';
import TasksPanel from './TasksPanel';
import { useAccount } from './useAccount';
import { useDocNames } from './useDocNames';

export default function FamilyWorkspace() {
  const { t } = useI18n();
  const { state, dispatch, capabilities } = useCase();
  const { user, loading, refresh } = useAccount();
  const nameOf = useDocNames();
  const [workspaces, setWorkspaces] = useState(null);
  const [wid, setWid] = useState(null);
  const [error, setError] = useState(null);
  const [cases, setCases] = useState(null);
  const [cid, setCid] = useState(null);
  const [caseData, setCaseData] = useState(null);
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState(null);
  const [docs, setDocs] = useState([]);
  const [tick, setTick] = useState(0);
  const [inviteTask, setInviteTask] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setError(null);
    listWorkspaces()
      .then((ws) => {
        setWorkspaces(ws);
        const keep = ws.find((w) => w.id === state.workspace?.id) || ws[0];
        setWid(keep ? keep.id : null);
      })
      .catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const ws = workspaces?.find((w) => w.id === wid) || null;
  const role = ws?.role;
  const defaults = roleDefaults(role);

  useEffect(() => {
    if (!ws || role === 'helper') return;
    setCases(null);
    listCases(ws.id)
      .then((cs) => {
        setCases(cs);
        const keep = cs.find((c) => c.id === state.workspace?.caseId) || cs[0];
        setCid(keep ? keep.id : null);
      })
      .catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws?.id, role]);

  const reload = useCallback(async () => {
    if (!ws || role === 'helper') return;
    setError(null);
    try {
      const jobs = [];
      if (defaults.members) jobs.push(listMembers(ws.id).then(setMembers));
      if (cid) {
        jobs.push(listTasks(cid).then(setTasks));
        jobs.push(getCase(cid).then(setCaseData));
        jobs.push(listDocuments(cid).then(setDocs).catch(() => setDocs([])));
      } else setTasks([]);
      await Promise.all(jobs);
      setTick((x) => x + 1);
    } catch (e) {
      setError(e);
    }
  }, [ws, role, cid, defaults.members]);

  useEffect(() => {
    reload();
  }, [reload]);

  const facts = caseData?.facts;
  const relationOf = useCallback(
    (pid) => {
      const p = facts?.people?.find((x) => x.id === pid);
      if (!p) return '';
      const k = `family.rel.${p.relation_to_user}`;
      return t(k) === k ? p.relation_to_user : t(k);
    },
    [facts, t],
  );

  const docOptions = useMemo(() => {
    const keys = planDocumentKeys(caseData?.plan);
    if (facts?.deceased_id && !keys.some((k) => k.key === `death-certificate|${facts.deceased_id}`)) {
      keys.unshift({ key: `death-certificate|${facts.deceased_id}`, document_id: 'death-certificate' });
    }
    return keys.map((k) => {
      const [doc, who] = k.key.split('|');
      const rel = relationOf(who);
      return { key: k.key, label: rel ? `${nameOf(doc)} · ${rel}` : nameOf(doc) };
    });
  }, [caseData, facts, relationOf, nameOf]);

  const claimOptions = useMemo(
    () =>
      (facts?.assets || []).map((a) => ({
        asset_id: a.id,
        label: `${t(`cat.${a.category}`)} · ${a.institution?.name || a.institution?.id || ''}`,
      })),
    [facts, t],
  );
  const files = docs.filter((d) => d.server_files?.length);

  async function removeWorkspace() {
    setBusy(true);
    try {
      await deleteWorkspace(ws.id);
      if (state.workspace?.id === ws.id) {
        dispatch({ type: 'SLICE', slice: 'workspace', value: null });
        if (state.save === 'workspace') dispatch({ type: 'SLICE', slice: 'save', value: 'memory' });
      }
      setConfirmDelete(false);
      const left = await listWorkspaces();
      setWorkspaces(left);
      setWid(left[0]?.id || null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="narrow"><Loading /></div>;
  if (!user) {
    return (
      <div className="narrow stack">
        <h1>{t('family.title')}</h1>
        <p className="muted">{t('family.lead_guest')}</p>
        <AuthForms onDone={refresh} />
        <section className="card quiet stack">
          <h2>{t('family.roles.title')}</h2>
          <RoleGuide />
        </section>
      </div>
    );
  }

  return (
    <div className="stack" style={{ maxWidth: 980, margin: '0 auto' }}>
      <h1>{t('family.title')}</h1>
      <ErrorNotice error={error} onRetry={error ? () => window.location.reload() : undefined} />
      {workspaces === null && !error ? <Loading /> : null}
      {workspaces && !workspaces.length ? (
        <div className="card stack">
          <p style={{ margin: 0 }}>{t('family.no_workspace')}</p>
          <div className="row">
            <Link className="btn primary" href={state.facts ? '/save' : '/start'}>
              {state.facts ? t('family.save_first') : t('family.start_first')}
            </Link>
          </div>
          <p className="small muted" style={{ margin: 0 }}>{t('family.invited_hint')}</p>
        </div>
      ) : null}
      {workspaces?.length > 1 ? (
        <div className="field" style={{ maxWidth: 420 }}>
          <label htmlFor="ws-pick">{t('family.pick_ws')}</label>
          <select id="ws-pick" value={wid || ''} onChange={(e) => setWid(e.target.value)}>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} · {t(`family.role.${w.role}`)}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {ws ? (
        <>
          <p className="muted" style={{ margin: 0 }}>
            <strong>{ws.name}</strong> · {t('family.your_role', { role: t(`family.role.${role}`) })}
          </p>
          {role === 'helper' ? (
            <section className="stack" aria-labelledby="h-mytasks">
              <h2 id="h-mytasks">{t('family.helper.title')}</h2>
              <HelperTasks workspaceId={ws.id} />
            </section>
          ) : (
            <>
              <nav aria-label={t('family.toc')}>
                <ul className="v-toc">
                  {defaults.members ? <li><a href="#members">{t('family.members.title')}</a></li> : null}
                  {defaults.members ? <li><a href="#invite">{t('family.invite.title')}</a></li> : null}
                  <li><a href="#tasks">{t('family.tasks.heading')}</a></li>
                  {defaults.activity ? <li><a href="#activity">{t('family.activity.title')}</a></li> : null}
                  <li><a href="#roles">{t('family.roles.title')}</a></li>
                </ul>
              </nav>
              {cases && cases.length > 1 ? (
                <div className="field" style={{ maxWidth: 420 }}>
                  <label htmlFor="case-pick">{t('family.pick_case')}</label>
                  <select id="case-pick" value={cid || ''} onChange={(e) => setCid(e.target.value)}>
                    {cases.map((c, i) => (
                      <option key={c.id} value={c.id}>
                        {c.title || t('family.case_n', { n: i + 1 })}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {caseData?.case?.sample ? <p className="notice sample">{t('family.sample_case')}</p> : null}
              {defaults.members ? (
                <section id="members" className="card stack v-section" aria-labelledby="h-members">
                  <h2 id="h-members">
                    <Icon name="people" /> {t('family.members.title')}
                  </h2>
                  <MembersPanel wid={ws.id} myRole={role} members={members} reload={reload} files={files} claims={claimOptions} />
                </section>
              ) : null}
              {defaults.members ? (
                <section id="invite" className="card stack v-section" aria-labelledby="h-invite">
                  <h2 id="h-invite">
                    <Icon name="plus" /> {t('family.invite.title')}
                  </h2>
                  <p className="small" style={{ margin: 0 }}>{t('family.invite.lead')}</p>
                  <InvitePanel wid={ws.id} myRole={role} tasks={tasks || []} presetTaskId={inviteTask} onPresetUsed={() => setInviteTask(null)} />
                </section>
              ) : null}
              <section id="tasks" className="card stack v-section" aria-labelledby="h-tasks">
                <h2 id="h-tasks">
                  <Icon name="list" /> {t('family.tasks.heading')}
                </h2>
                {cases && !cases.length ? (
                  <p className="muted">{t('family.no_case')}</p>
                ) : cid ? (
                  <TasksPanel
                    caseId={cid}
                    myRole={role}
                    members={members}
                    docOptions={docOptions}
                    tasks={tasks}
                    reload={reload}
                    today={capabilities?.today}
                    onInviteForTask={
                      defaults.members
                        ? (id) => {
                            setInviteTask(id);
                            document.getElementById('invite')?.scrollIntoView({ block: 'start' });
                          }
                        : undefined
                    }
                  />
                ) : (
                  <Loading />
                )}
              </section>
              {defaults.activity ? (
                <section id="activity" className="card stack v-section" aria-labelledby="h-activity">
                  <h2 id="h-activity">
                    <Icon name="calendar" /> {t('family.activity.title')}
                  </h2>
                  <ActivityPanel wid={ws.id} refreshKey={tick} />
                </section>
              ) : null}
            </>
          )}
          <section id="roles" className="card quiet stack v-section" aria-labelledby="h-roles">
            <h2 id="h-roles">{t('family.roles.title')}</h2>
            <RoleGuide current={role} />
            <p className="small" style={{ margin: 0 }}>{t('family.roles.grants_note')}</p>
            <p className="small notice warn" style={{ margin: 0 }}>{t('family.revoke.limits')}</p>
          </section>
          {role === 'owner' ? (
            <section className="card stack" aria-labelledby="h-delws">
              <h2 id="h-delws">{t('family.delete_ws.title')}</h2>
              <p style={{ margin: 0 }}>{t('family.delete_ws.body')}</p>
              <div>
                <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
                  {t('family.delete_ws.button')}
                </button>
              </div>
              <ConfirmDialog
                open={confirmDelete}
                danger
                busy={busy}
                title={t('family.delete_ws.confirm_title', { name: ws.name })}
                confirmLabel={t('family.delete_ws.confirm')}
                onCancel={() => setConfirmDelete(false)}
                onConfirm={removeWorkspace}
                requireAck
                ackLabel={t('family.delete_ws.ack')}
              >
                <p>{t('family.delete_ws.body')}</p>
                <p className="notice warn">{t('family.revoke.limits')}</p>
              </ConfirmDialog>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
