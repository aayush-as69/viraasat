// API client. All calls go to the same origin (/v1/...), proxied to the FastAPI service.
// Never put personal data in URLs: send it in request bodies.

let csrfToken = null;

export function setCsrf(token) {
  csrfToken = token;
}

export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = error?.code || (status === 0 ? 'lost_connection' : 'error');
    this.hint = error?.hint || '';
    this.details = error || {};
  }
}

export async function api(path, { method = 'GET', body, headers = {}, timeoutMs = 30000, raw = false, form } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const h = { ...headers };
  if (method !== 'GET' && csrfToken) h['x-csrf-token'] = csrfToken;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, { method, headers: h, body: payload, credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal });
  } catch (e) {
    clearTimeout(timer);
    throw new ApiError(0, { code: 'lost_connection', message: e?.name === 'AbortError' ? 'The request took too long.' : 'Connection lost.' });
  }
  clearTimeout(timer);
  if (raw) {
    if (!res.ok) throw new ApiError(res.status, (await safeJson(res))?.error);
    return res;
  }
  const data = await safeJson(res);
  if (!res.ok) throw new ApiError(res.status, data?.error);
  return data;
}

async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function startSession() {
  const s = await api('/v1/session');
  setCsrf(s.csrf_token);
  return s;
}
