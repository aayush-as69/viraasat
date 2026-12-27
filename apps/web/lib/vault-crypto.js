// Crypto core of the on-device vault. Pure: uses only WebCrypto (globalThis.crypto.subtle), so it runs in
// the browser and in Node's test runner. No storage here; see vault.js (logic) and vault-idb.js (IndexedDB).
//
// Design
// - A random 256-bit AES-GCM data key encrypts every record.
// - The data key is stored only in wrapped form: wrapped with a key-encryption key derived from the
//   passphrase with PBKDF2-SHA-256 (per-vault random salt, high iteration count).
// - Unwrapped keys are non-extractable CryptoKey objects held in memory only. Nothing derived from the
//   passphrase is ever written next to the ciphertext.
// - Each record is bound to its vault, id and kind through AES-GCM additional data, so records cannot be
//   swapped between slots or vaults without failing authentication.
// - A forgotten passphrase cannot be recovered. There is no back door, by design.

export const VAULT_FORMAT = 'viraasat-vault';
export const BACKUP_FORMAT = 'viraasat-vault-backup';
export const VAULT_VERSION = 1;
// OWASP's 2023 guidance for PBKDF2-HMAC-SHA256 is 600,000 iterations.
export const DEFAULT_ITERATIONS = 600_000;
export const MIN_ITERATIONS = 1_000; // only tests go this low; real vaults are created with the default
export const MIN_PASSPHRASE_LENGTH = 10;

export class VaultError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'VaultError';
    this.code = code;
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function subtle() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new VaultError('unsupported', 'This browser does not offer secure encryption (WebCrypto).');
  return c.subtle;
}

export function randomBytes(n) {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function randomId(bytes = 12) {
  return Array.from(randomBytes(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function toB64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}

export function fromB64(str) {
  if (typeof str !== 'string') throw new VaultError('corrupt', 'Expected base64 text.');
  let bin;
  try {
    bin = atob(str);
  } catch {
    throw new VaultError('corrupt', 'Invalid base64 text.');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function checkPassphrase(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.normalize('NFC').length < MIN_PASSPHRASE_LENGTH) {
    throw new VaultError('weak_passphrase', `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
  }
}

async function deriveKek(passphrase, salt, iterations) {
  const base = await subtle().importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ]);
}

function wrapAad(vaultId) {
  return enc.encode(`${VAULT_FORMAT}:v${VAULT_VERSION}:data-key:${vaultId}`);
}

async function wrapWith(passphrase, dataKey, vaultId, iterations) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kek = await deriveKek(passphrase, salt, iterations);
  const wrapped = await subtle().wrapKey('raw', dataKey, kek, { name: 'AES-GCM', iv, additionalData: wrapAad(vaultId) });
  return {
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toB64(salt) },
    wrap: { alg: 'AES-GCM', iv: toB64(iv), key: toB64(new Uint8Array(wrapped)) },
  };
}

export function validateHeader(header) {
  const ok =
    header &&
    header.format === VAULT_FORMAT &&
    header.v === VAULT_VERSION &&
    typeof header.id === 'string' &&
    header.kdf?.name === 'PBKDF2' &&
    header.kdf?.hash === 'SHA-256' &&
    Number.isInteger(header.kdf?.iterations) &&
    header.kdf.iterations >= MIN_ITERATIONS &&
    typeof header.kdf?.salt === 'string' &&
    header.wrap?.alg === 'AES-GCM' &&
    typeof header.wrap?.iv === 'string' &&
    typeof header.wrap?.key === 'string';
  if (!ok) throw new VaultError('corrupt', 'This is not a Viraasat vault, or it is damaged.');
  return header;
}

/** Create a new vault header. Returns the header (safe to store) and the in-memory data key. */
export async function createHeader(passphrase, { iterations = DEFAULT_ITERATIONS, now = () => new Date() } = {}) {
  checkPassphrase(passphrase);
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS) throw new VaultError('unsupported', 'Iteration count too low.');
  const id = randomId(16);
  const extractable = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const wrapped = await wrapWith(passphrase, extractable, id, iterations);
  const header = { format: VAULT_FORMAT, v: VAULT_VERSION, id, createdAt: now().toISOString(), ...wrapped };
  // Re-open through the normal path so the key we hand back is non-extractable.
  const key = await openHeader(header, passphrase);
  return { header, key };
}

async function unwrap(header, passphrase, extractable) {
  validateHeader(header);
  if (typeof passphrase !== 'string' || !passphrase) throw new VaultError('wrong_passphrase', 'The passphrase did not open this vault.');
  const kek = await deriveKek(passphrase, fromB64(header.kdf.salt), header.kdf.iterations);
  try {
    return await subtle().unwrapKey(
      'raw',
      fromB64(header.wrap.key),
      kek,
      { name: 'AES-GCM', iv: fromB64(header.wrap.iv), additionalData: wrapAad(header.id) },
      { name: 'AES-GCM', length: 256 },
      extractable,
      ['encrypt', 'decrypt'],
    );
  } catch {
    throw new VaultError('wrong_passphrase', 'The passphrase did not open this vault.');
  }
}

/** Open a header with a passphrase. Throws VaultError('wrong_passphrase') on failure. */
export function openHeader(header, passphrase) {
  return unwrap(header, passphrase, false);
}

/** Re-wrap the same data key under a new passphrase (new salt). Existing records stay valid. */
export async function rewrapHeader(header, oldPassphrase, newPassphrase, { iterations } = {}) {
  checkPassphrase(newPassphrase);
  const k = await unwrap(header, oldPassphrase, true); // extractable only for this moment, never stored
  const wrapped = await wrapWith(newPassphrase, k, header.id, iterations || header.kdf.iterations);
  const next = { ...header, ...wrapped, rewrappedAt: new Date().toISOString() };
  return { header: next, key: await openHeader(next, newPassphrase) };
}

function recordAad(vaultId, id, kind) {
  return enc.encode(`${VAULT_FORMAT}:v${VAULT_VERSION}:record:${vaultId}:${id}:${kind}`);
}

/** Encrypt bytes into a storable record. */
export async function sealBytes(key, vaultId, id, kind, bytes) {
  const iv = randomBytes(12);
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: recordAad(vaultId, id, kind) }, key, data);
  return { id, kind, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function openBytes(key, vaultId, rec) {
  if (!rec || typeof rec.id !== 'string' || typeof rec.kind !== 'string') throw new VaultError('corrupt', 'Damaged record.');
  try {
    const pt = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromB64(rec.iv), additionalData: recordAad(vaultId, rec.id, rec.kind) },
      key,
      fromB64(rec.ct),
    );
    return new Uint8Array(pt);
  } catch (e) {
    if (e instanceof VaultError) throw e;
    throw new VaultError('corrupt', 'A saved item could not be decrypted. It may be damaged.');
  }
}

export async function sealJson(key, vaultId, id, kind, value) {
  return sealBytes(key, vaultId, id, kind, enc.encode(JSON.stringify(value)));
}

export async function openJson(key, vaultId, rec) {
  return JSON.parse(dec.decode(await openBytes(key, vaultId, rec)));
}

export async function sha256Hex(bytes) {
  const d = await subtle().digest('SHA-256', bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

const MANIFEST_ID = '__manifest__';

/**
 * Build an encrypted backup. Everything in it is ciphertext except the header (which holds only the
 * wrapped key, salt and iteration count). A signed manifest lists the records so a truncated or
 * tampered file is detected on restore.
 */
export async function buildBackup(key, header, records, { now = () => new Date() } = {}) {
  validateHeader(header);
  const exportedAt = now().toISOString();
  const ids = records.map((r) => r.id).sort();
  const manifest = await sealJson(key, header.id, MANIFEST_ID, 'manifest', { ids, count: ids.length, exportedAt });
  return { format: BACKUP_FORMAT, v: VAULT_VERSION, exportedAt, header, manifest, records };
}

/**
 * Check a backup with its passphrase. Returns {header, records, key} if every record decrypts and the
 * manifest matches. Throws VaultError: bad_backup, wrong_passphrase or corrupt.
 */
export async function verifyBackup(backup, passphrase) {
  let b = backup;
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b);
    } catch {
      throw new VaultError('bad_backup', 'This file is not a Viraasat backup.');
    }
  }
  if (!b || b.format !== BACKUP_FORMAT || b.v !== VAULT_VERSION || !Array.isArray(b.records) || !b.manifest) {
    throw new VaultError('bad_backup', 'This file is not a Viraasat backup.');
  }
  validateHeader(b.header);
  const key = await openHeader(b.header, passphrase);
  let manifest;
  try {
    manifest = await openJson(key, b.header.id, b.manifest);
  } catch {
    throw new VaultError('corrupt', 'The backup has been changed or damaged.');
  }
  const ids = b.records.map((r) => r.id).sort();
  if (manifest.count !== ids.length || JSON.stringify(manifest.ids) !== JSON.stringify(ids)) {
    throw new VaultError('corrupt', 'The backup is incomplete or has been changed.');
  }
  for (const r of b.records) await openBytes(key, b.header.id, r); // every record must authenticate
  return { header: b.header, records: b.records, key, exportedAt: b.exportedAt };
}
