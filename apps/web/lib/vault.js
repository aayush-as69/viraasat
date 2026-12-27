// The on-device encrypted vault: files, their links to checklist items, and an optional saved copy of
// the case. Storage is pluggable: MemoryAdapter for tests, vault-idb.js (IndexedDB) in the browser.
// Nothing here touches localStorage. Pure enough to run under node:test (needs only WebCrypto).
import {
  VaultError,
  buildBackup,
  createHeader,
  openHeader,
  openBytes,
  openJson,
  randomId,
  rewrapHeader,
  sealBytes,
  sealJson,
  sha256Hex,
  validateHeader,
  verifyBackup,
  DEFAULT_ITERATIONS,
} from './vault-crypto.js';

export { VaultError } from './vault-crypto.js';

export const INDEX_ID = 'index';
export const CASE_ID = 'case';
export const DEFAULT_AUTO_LOCK_MS = 5 * 60 * 1000;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/** In-memory storage with the same interface as the IndexedDB adapter. */
export class MemoryAdapter {
  constructor() {
    this.header = null;
    this.records = new Map();
  }
  async getHeader() {
    return this.header ? structuredClone(this.header) : null;
  }
  async setHeader(h) {
    this.header = structuredClone(h);
  }
  async getRecord(id) {
    const r = this.records.get(id);
    return r ? structuredClone(r) : null;
  }
  async putRecord(rec) {
    this.records.set(rec.id, structuredClone(rec));
  }
  async deleteRecord(id) {
    this.records.delete(id);
  }
  async listRecords() {
    return [...this.records.values()].map((r) => structuredClone(r));
  }
  async replaceAll(header, records) {
    this.header = structuredClone(header);
    this.records = new Map(records.map((r) => [r.id, structuredClone(r)]));
  }
  async clear() {
    this.header = null;
    this.records.clear();
  }
}

function emptyIndex() {
  return { files: [] };
}

/** Sniff the real type from the first bytes; never trust the file name or the browser's claim alone. */
export function sniffType(bytes) {
  const b = bytes;
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'application/pdf';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return 'image/webp';
  return null;
}

export class Vault {
  constructor({ adapter, iterations = DEFAULT_ITERATIONS, autoLockMs = DEFAULT_AUTO_LOCK_MS, timers = globalThis, now = () => new Date() } = {}) {
    if (!adapter) throw new Error('Vault needs a storage adapter');
    this.adapter = adapter;
    this.iterations = iterations;
    this.autoLockMs = autoLockMs;
    this.timers = timers;
    this.now = now;
    this.header = null;
    this.key = null; // CryptoKey, non-extractable, memory only
    this.index = null;
    this.timer = null;
    this.listeners = new Set();
    this.version = 0;
    this.ready = false;
    this.lockedReason = null;
  }

  // ---------------------------------------------------------------- lifecycle

  async init() {
    this.header = await this.adapter.getHeader();
    if (this.header) validateHeader(this.header);
    this.ready = true;
    this.emit();
    return this.status();
  }

  status() {
    if (!this.ready) return 'loading';
    if (!this.header) return 'none';
    return this.key ? 'unlocked' : 'locked';
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.version += 1;
    for (const fn of this.listeners) fn(this.version);
  }

  async create(passphrase) {
    if (!this.ready) await this.init();
    if (this.header) throw new VaultError('exists', 'A vault already exists on this device.');
    const { header, key } = await createHeader(passphrase, { iterations: this.iterations, now: this.now });
    await this.adapter.setHeader(header);
    this.header = header;
    this.key = key;
    this.index = emptyIndex();
    await this.writeIndex();
    this.lockedReason = null;
    this.armTimer();
    this.emit();
  }

  async unlock(passphrase) {
    if (!this.ready) await this.init();
    if (!this.header) throw new VaultError('not_found', 'There is no vault on this device.');
    const key = await openHeader(this.header, passphrase);
    this.key = key;
    const rec = await this.adapter.getRecord(INDEX_ID);
    this.index = rec ? await openJson(key, this.header.id, rec) : emptyIndex();
    this.applySettings();
    this.lockedReason = null;
    this.armTimer();
    this.emit();
  }

  lock(reason = 'manual') {
    this.key = null;
    this.index = null;
    this.lockedReason = this.header ? reason : null;
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.emit();
  }

  /** Call on user activity; restarts the inactivity timer. */
  touch() {
    if (this.key) this.armTimer();
  }

  armTimer() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = this.autoLockMs > 0 ? this.timers.setTimeout(() => this.lock('inactivity'), this.autoLockMs) : null;
  }

  /** Change the inactivity timeout. Kept inside the encrypted index, so it applies after the next unlock too. */
  async setAutoLock(ms) {
    this.requireKey();
    this.autoLockMs = ms;
    this.index.autoLockMs = ms;
    await this.writeIndex();
    this.armTimer();
    this.emit();
  }

  applySettings() {
    if (this.index && Number.isInteger(this.index.autoLockMs) && this.index.autoLockMs > 0) this.autoLockMs = this.index.autoLockMs;
  }

  requireKey() {
    if (!this.key) throw new VaultError('locked', 'Unlock the vault first.');
    this.touch();
    return this.key;
  }

  async changePassphrase(oldPassphrase, newPassphrase) {
    this.requireKey();
    const { header, key } = await rewrapHeader(this.header, oldPassphrase, newPassphrase);
    await this.adapter.setHeader(header);
    this.header = header;
    this.key = key;
    this.emit();
  }

  /** Delete everything on this device: header, files, saved case. Cannot be undone. */
  async destroy() {
    await this.adapter.clear();
    this.header = null;
    this.key = null;
    this.index = null;
    this.lockedReason = null;
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.emit();
  }

  // ---------------------------------------------------------------- records

  async seal(id, kind, value) {
    const key = this.requireKey();
    const rec = value instanceof Uint8Array ? await sealBytes(key, this.header.id, id, kind, value) : await sealJson(key, this.header.id, id, kind, value);
    await this.adapter.putRecord({ ...rec, updatedAt: this.now().toISOString() });
  }

  async writeIndex() {
    await this.seal(INDEX_ID, 'index', this.index);
  }

  listFiles() {
    this.requireKey();
    return this.index.files.map((f) => ({ ...f, links: [...f.links] }));
  }

  getFile(id) {
    this.requireKey();
    const f = this.index.files.find((x) => x.id === id);
    return f ? { ...f, links: [...f.links] } : null;
  }

  /** Add a file. bytes: Uint8Array. Returns the stored metadata. */
  async addFile({ name, bytes, source = 'import', claimedType }) {
    this.requireKey();
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) throw new VaultError('empty', 'The file is empty.');
    if (bytes.length > MAX_FILE_BYTES) throw new VaultError('too_large', 'The file is too large.');
    const type = sniffType(bytes);
    if (!type || !ACCEPTED_TYPES.includes(type)) throw new VaultError('unsupported_type', 'Only PDF, JPEG, PNG and WebP files can be kept.');
    const id = 'f_' + randomId(10);
    const sha256 = await sha256Hex(bytes);
    const meta = {
      id,
      name: String(name || (type === 'application/pdf' ? 'document.pdf' : 'photo')).slice(0, 120),
      type,
      claimedType: claimedType || null,
      size: bytes.length,
      sha256,
      source,
      addedAt: this.now().toISOString(),
      rotation: 0,
      links: [],
      docType: null, // confirmed by the person, never set automatically
      text: null, // {source: 'pdf_text'|'manual'|'server_ocr', pages:[{text, items, width, height}], masked}
      dismissed: [],
      history: [],
    };
    await this.seal(`blob:${id}`, 'file', bytes);
    this.index.files.push(meta);
    await this.writeIndex();
    this.emit();
    return { ...meta };
  }

  async readFile(id) {
    const key = this.requireKey();
    const rec = await this.adapter.getRecord(`blob:${id}`);
    if (!rec) throw new VaultError('not_found', 'That file is no longer in the vault.');
    return openBytes(key, this.header.id, rec);
  }

  async updateFile(id, patch) {
    this.requireKey();
    const f = this.index.files.find((x) => x.id === id);
    if (!f) throw new VaultError('not_found', 'That file is no longer in the vault.');
    const allowed = ['name', 'rotation', 'docType', 'text', 'dismissed'];
    for (const k of Object.keys(patch)) if (allowed.includes(k)) f[k] = patch[k];
    if (typeof f.rotation === 'number') f.rotation = ((Math.round(f.rotation / 90) * 90) % 360 + 360) % 360;
    await this.writeIndex();
    this.emit();
    return { ...f, links: [...f.links] };
  }

  /** Replace a file's content but keep its links. The old bytes are removed; the change is noted. */
  async replaceFile(id, { name, bytes, source = 'import' }) {
    this.requireKey();
    const f = this.index.files.find((x) => x.id === id);
    if (!f) throw new VaultError('not_found', 'That file is no longer in the vault.');
    const type = sniffType(bytes);
    if (!type || !ACCEPTED_TYPES.includes(type)) throw new VaultError('unsupported_type', 'Only PDF, JPEG, PNG and WebP files can be kept.');
    if (bytes.length > MAX_FILE_BYTES) throw new VaultError('too_large', 'The file is too large.');
    f.history.push({ replacedAt: this.now().toISOString(), previousSha256: f.sha256, previousName: f.name });
    f.sha256 = await sha256Hex(bytes);
    f.name = String(name || f.name).slice(0, 120);
    f.type = type;
    f.size = bytes.length;
    f.source = source;
    f.rotation = 0;
    f.text = null;
    f.docType = null;
    f.dismissed = [];
    await this.seal(`blob:${id}`, 'file', bytes);
    await this.writeIndex();
    this.emit();
    return { ...f, links: [...f.links] };
  }

  async deleteFile(id) {
    this.requireKey();
    this.index.files = this.index.files.filter((x) => x.id !== id);
    await this.adapter.deleteRecord(`blob:${id}`);
    await this.writeIndex();
    this.emit();
  }

  async link(id, itemKey) {
    this.requireKey();
    const f = this.index.files.find((x) => x.id === id);
    if (!f) throw new VaultError('not_found', 'That file is no longer in the vault.');
    if (!f.links.includes(itemKey)) f.links.push(itemKey);
    await this.writeIndex();
    this.emit();
  }

  async unlink(id, itemKey) {
    this.requireKey();
    const f = this.index.files.find((x) => x.id === id);
    if (!f) return;
    f.links = f.links.filter((k) => k !== itemKey);
    await this.writeIndex();
    this.emit();
  }

  filesFor(itemKey) {
    if (!this.key) return [];
    return this.index.files.filter((f) => f.links.includes(itemKey)).map((f) => ({ ...f, links: [...f.links] }));
  }

  // ---------------------------------------------------------------- saved case

  async hasSavedCase() {
    return Boolean(await this.adapter.getRecord(CASE_ID));
  }

  /** Save the whole case (and an optional checklist snapshot for offline reading). */
  async saveCase(state, snapshot = null) {
    this.requireKey();
    const value = { savedAt: this.now().toISOString(), state, snapshot };
    await this.seal(CASE_ID, 'case', value);
    this.index.caseSavedAt = value.savedAt;
    await this.writeIndex();
    this.emit();
    return value.savedAt;
  }

  async loadCase() {
    const key = this.requireKey();
    const rec = await this.adapter.getRecord(CASE_ID);
    if (!rec) return null;
    return openJson(key, this.header.id, rec);
  }

  async deleteCase() {
    this.requireKey();
    await this.adapter.deleteRecord(CASE_ID);
    delete this.index.caseSavedAt;
    await this.writeIndex();
    this.emit();
  }

  // ---------------------------------------------------------------- backup

  /** Encrypted backup as a JSON string. Opening it needs the passphrase that was in use when exported. */
  async exportBackup() {
    const key = this.requireKey();
    const records = (await this.adapter.listRecords()).map(({ id, kind, iv, ct }) => ({ id, kind, iv, ct }));
    const backup = await buildBackup(key, this.header, records, { now: this.now });
    return JSON.stringify(backup);
  }

  /**
   * Replace this device's vault with a backup. The whole backup is checked before anything is replaced,
   * so a wrong passphrase or a damaged file leaves the current vault untouched.
   */
  async restoreBackup(json, passphrase) {
    const { header, records, key } = await verifyBackup(json, passphrase);
    const now = this.now().toISOString();
    await this.adapter.replaceAll(
      header,
      records.map((r) => ({ ...r, updatedAt: now })),
    );
    this.header = header;
    this.key = key;
    const rec = await this.adapter.getRecord(INDEX_ID);
    this.index = rec ? await openJson(key, header.id, rec) : emptyIndex();
    this.applySettings();
    this.ready = true;
    this.lockedReason = null;
    this.armTimer();
    this.emit();
  }
}
