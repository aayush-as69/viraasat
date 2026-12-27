// Saved workspaces, accounts and family sharing: thin API calls plus pure helpers.
// Pure helpers have no React imports so they can be unit tested with `node --test`.
// Personal data goes in request bodies only, never in URLs or storage.
import { api, setCsrf } from './api.js';

export const ROLES = ['owner', 'coordinator', 'helper', 'viewer'];
export const INVITE_ROLES = ['helper', 'coordinator', 'viewer'];
export const GRANT_SCOPES = ['balances', 'claims', 'files', 'exports'];
export const CONSENT_KINDS = ['external_ai', 'speech', 'document_processing', 'sharing'];

// Document states the server accepts when a case moves into a workspace.
const SERVER_DOC_STATES = new Set(['have_paper', 'missing', 'needs_checking', 'expired', 'not_applicable']);

/** A fresh key for retry-safe writes. The same key is reused when the person presses the button again. */
export function newIdempotencyKey() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Exactly what moves when a guest case is saved to a workspace.
 * People move as relations only (no names), assets as category and institution, documents as statuses.
 * Files never move: a file on this device stays there unless the owner later shares one specific file.
 */
export function migrationPreview(state) {
  const facts = state?.facts;
  if (!facts) return null;
  const people = (facts.people || []).map((p) => ({
    id: p.id,
    relation: p.relation_to_user || 'other',
    deceased: !!p.is_deceased,
    minor: p.is_minor === true,
  }));
  const assets = (facts.assets || []).map((a) => ({
    id: a.id,
    category: a.category,
    product: a.product,
    institution: a.institution?.name || a.institution?.id || '',
    lead: a.lead_status && a.lead_status !== 'known',
    amountKnown: a.amount?.state === 'present',
  }));
  const documents = [];
  const filesStay = [];
  for (const [key, st] of Object.entries(state.statuses || {})) {
    const raw = st?.state;
    const onDevice = !!(st?.on_device || st?.fileId || st?.vaultId || raw === 'attached');
    let moved = raw;
    if (raw === 'attached' || raw === 'checked') moved = 'have_paper';
    if (onDevice) filesStay.push(key);
    if (SERVER_DOC_STATES.has(moved)) documents.push({ key, from: raw, state: moved, onDevice });
  }
  return {
    people,
    assets,
    documents,
    filesStay,
    claimsTracked: Object.keys(state.claims || {}).length,
    releaseId: state.releaseId,
    sample: state.mode === 'sample',
  };
}

/** The request body for POST /v1/workspaces/{id}/cases, built from the same preview the person saw. */
export function migrationBody(state, title = '') {
  const preview = migrationPreview(state);
  if (!preview) throw new Error('Nothing to move yet.');
  const document_statuses = {};
  for (const d of preview.documents) document_statuses[d.key] = { state: d.state, on_device: d.onDevice };
  return { title: title.slice(0, 80), facts: state.facts, release_id: state.releaseId, document_statuses };
}

/** Read an invitation token from a URL fragment such as "#abc". Tokens never travel in a query string. */
export function parseInviteFragment(hash) {
  if (!hash || typeof hash !== 'string') return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const token = raw.split('&')[0].replace(/^token=/, '').trim();
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(token)) return null;
  return token;
}

/** Which grants a member has, as a set of scopes plus the single-item grants. */
export function grantSummary(grants = []) {
  const scopes = new Set();
  const items = [];
  for (const g of grants) {
    if (g.resource_id) items.push(g);
    else scopes.add(g.scope);
  }
  return { scopes, items };
}

/** What a role can do by default, before any grants. Mirrors services/permissions.py; the server still decides. */
export function roleDefaults(role) {
  switch (role) {
    case 'owner':
      return { claims: true, tasks: 'all', manageTasks: true, members: true, balances: true, files: true, exports: true, activity: true };
    case 'coordinator':
      return { claims: true, tasks: 'all', manageTasks: true, members: true, balances: false, files: false, exports: false, activity: true };
    case 'viewer':
      return { claims: true, tasks: 'all', manageTasks: false, members: false, balances: false, files: false, exports: false, activity: false };
    case 'helper':
    default:
      return { claims: false, tasks: 'assigned', manageTasks: false, members: false, balances: false, files: false, exports: false, activity: false };
  }
}

/** Roles that a person with `role` may invite. Coordinators may only invite helpers. */
export function invitableRoles(role) {
  if (role === 'owner') return INVITE_ROLES;
  if (role === 'coordinator') return ['helper'];
  return [];
}

/** Map an activity action to an i18n key; unknown actions fall back to a generic label. */
const ACTIVITY = new Set([
  'workspace_created',
  'workspace_deleted',
  'case_created',
  'case_deleted',
  'case_exported',
  'facts_corrected',
  'invitation_created',
  'invitation_accepted',
  'member_revoked',
  'grant_revoked',
  'grant_balances',
  'grant_claims',
  'grant_files',
  'grant_exports',
  'grant_file',
  'grant_claim',
  'task_created',
  'task_updated',
  'claim_updated',
  'claim_stage_changed',
  'document_status',
  'file_shared',
  'file_downloaded',
  'file_deleted',
]);
export function activityKey(action) {
  return ACTIVITY.has(action) ? `family.activity.${action}` : 'family.activity.other';
}

/** Collect the document keys a plan asks for (e.g. "death-certificate|p_father"), once each. */
export function planDocumentKeys(plan) {
  const seen = new Map();
  for (const r of plan?.results || []) {
    for (const g of r.checklist || []) {
      for (const set of g.sets || []) {
        for (const it of set) {
          if (it?.key && !seen.has(it.key)) seen.set(it.key, { key: it.key, document_id: it.document_id || it.key.split('|')[0], name: it.name || null });
        }
      }
    }
  }
  return [...seen.values()];
}

/** Find a readable document name in any release's document table; fall back to a tidy version of the id. */
export function documentName(docType, releases, pick) {
  for (const rel of releases || []) {
    const d = rel?.documents?.[docType];
    if (d?.name) return pick ? pick(d.name) : d.name.en;
  }
  return String(docType || '').replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

// ------------------------------------------------------------------ API calls

export async function register({ email, password, display_name }) {
  const r = await api('/v1/auth/register', { method: 'POST', body: { email, password, display_name } });
  setCsrf(r.csrf_token);
  return r;
}

export async function login({ email, password }) {
  const r = await api('/v1/auth/login', { method: 'POST', body: { email, password } });
  setCsrf(r.csrf_token);
  return r;
}

export const logout = () => api('/v1/auth/logout', { method: 'POST' });
export const closeAccount = () => api('/v1/auth/close-account', { method: 'POST' });
export const listWorkspaces = () => api('/v1/workspaces').then((r) => r.workspaces);
export const createWorkspace = (name) => api('/v1/workspaces', { method: 'POST', body: { name } }).then((r) => r.workspace);
export const moveCase = (wid, body, idemKey) =>
  api(`/v1/workspaces/${encodeURIComponent(wid)}/cases`, { method: 'POST', body, headers: { 'Idempotency-Key': idemKey } });
export const listCases = (wid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/cases`).then((r) => r.cases);
export const getCase = (cid) => api(`/v1/cases/${encodeURIComponent(cid)}`);
export const listMembers = (wid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/members`).then((r) => r.members);
export const addGrant = (wid, mid, scope, resource_id = null) =>
  api(`/v1/workspaces/${encodeURIComponent(wid)}/members/${encodeURIComponent(mid)}/grants`, { method: 'POST', body: { scope, resource_id } });
export const revokeGrant = (wid, gid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/grants/${encodeURIComponent(gid)}`, { method: 'DELETE' });
export const revokeMember = (wid, mid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/members/${encodeURIComponent(mid)}`, { method: 'DELETE' });
export const createInvite = (wid, role, task_id = null) =>
  api(`/v1/workspaces/${encodeURIComponent(wid)}/invitations`, { method: 'POST', body: { role, task_id } });
export const revokeInvite = (wid, iid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/invitations/${encodeURIComponent(iid)}`, { method: 'DELETE' });
export const acceptInvite = (token) => api('/v1/invitations/accept', { method: 'POST', body: { token } });
export const activity = (wid) => api(`/v1/workspaces/${encodeURIComponent(wid)}/activity`).then((r) => r.activity);
export const listTasks = (cid) => api(`/v1/cases/${encodeURIComponent(cid)}/tasks`).then((r) => r.tasks);
export const getTask = (tid) => api(`/v1/tasks/${encodeURIComponent(tid)}`).then((r) => r.task);
export const createTask = (cid, body) => api(`/v1/cases/${encodeURIComponent(cid)}/tasks`, { method: 'POST', body }).then((r) => r.task);
export const patchTask = (tid, body, version) =>
  api(`/v1/tasks/${encodeURIComponent(tid)}`, { method: 'PATCH', body, headers: version !== undefined ? { 'If-Match': String(version) } : {} }).then(
    (r) => r.task,
  );
export const listComments = (tid) => api(`/v1/tasks/${encodeURIComponent(tid)}/comments`).then((r) => r.comments);
export const addComment = (tid, body) => api(`/v1/tasks/${encodeURIComponent(tid)}/comments`, { method: 'POST', body: { body } }).then((r) => r.comment);
export const listDocuments = (cid) => api(`/v1/cases/${encodeURIComponent(cid)}/documents`).then((r) => r.documents);
export const listClaims = (cid) => api(`/v1/cases/${encodeURIComponent(cid)}/claims`).then((r) => r.claims);
export const setConsent = (kind, granted) => api('/v1/consents', { method: 'POST', body: { kind, granted } });
export const clearSession = () => api('/v1/session/clear', { method: 'POST' });
export const deleteWorkspace = (wid) => api(`/v1/workspaces/${encodeURIComponent(wid)}`, { method: 'DELETE' });
