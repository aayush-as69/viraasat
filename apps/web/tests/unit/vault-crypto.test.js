// Vault crypto core: round trips, wrong passphrase, tampering, backup verification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const C = await import('../../lib/vault-crypto.js');
const IT = 2000; // tests only; real vaults use DEFAULT_ITERATIONS

test('default iteration count follows current PBKDF2-SHA-256 guidance', () => {
  assert.ok(C.DEFAULT_ITERATIONS >= 600_000);
});

test('header round trip: the passphrase opens the data key, records decrypt', async () => {
  const { header, key } = await C.createHeader('correct horse battery', { iterations: IT });
  assert.equal(header.format, C.VAULT_FORMAT);
  assert.equal(header.kdf.name, 'PBKDF2');
  assert.equal(header.kdf.hash, 'SHA-256');
  assert.equal(header.kdf.iterations, IT);
  assert.equal(C.fromB64(header.kdf.salt).length, 16);
  assert.equal(key.extractable, false, 'the in-memory key cannot be exported');
  const rec = await C.sealJson(key, header.id, 'r1', 'case', { hello: 'नमस्ते', n: 1 });
  assert.ok(!rec.ct.includes('hello'));
  const again = await C.openHeader(header, 'correct horse battery');
  assert.deepEqual(await C.openJson(again, header.id, rec), { hello: 'नमस्ते', n: 1 });
});

test('the stored header holds nothing that opens the data without the passphrase', async () => {
  const { header } = await C.createHeader('another long passphrase', { iterations: IT });
  const text = JSON.stringify(header);
  assert.ok(!text.includes('another long passphrase'));
  assert.deepEqual(Object.keys(header).sort(), ['createdAt', 'format', 'id', 'kdf', 'v', 'wrap']);
});

test('each vault gets its own salt', async () => {
  const a = await C.createHeader('same passphrase here', { iterations: IT });
  const b = await C.createHeader('same passphrase here', { iterations: IT });
  assert.notEqual(a.header.kdf.salt, b.header.kdf.salt);
  assert.notEqual(a.header.wrap.key, b.header.wrap.key);
});

test('a wrong passphrase fails with wrong_passphrase', async () => {
  const { header } = await C.createHeader('correct horse battery', { iterations: IT });
  await assert.rejects(() => C.openHeader(header, 'correct horse batterz'), (e) => e.code === 'wrong_passphrase');
  await assert.rejects(() => C.openHeader(header, ''), (e) => e.code === 'wrong_passphrase');
});

test('short passphrases are refused', async () => {
  await assert.rejects(() => C.createHeader('short', { iterations: IT }), (e) => e.code === 'weak_passphrase');
});

test('records are bound to their id, kind and vault', async () => {
  const { header, key } = await C.createHeader('correct horse battery', { iterations: IT });
  const rec = await C.sealBytes(key, header.id, 'blob:a', 'file', new Uint8Array([1, 2, 3]));
  await assert.rejects(() => C.openBytes(key, header.id, { ...rec, id: 'blob:b' }), (e) => e.code === 'corrupt');
  await assert.rejects(() => C.openBytes(key, header.id, { ...rec, kind: 'case' }), (e) => e.code === 'corrupt');
  await assert.rejects(() => C.openBytes(key, 'other-vault', rec), (e) => e.code === 'corrupt');
  const flipped = C.fromB64(rec.ct);
  flipped[0] ^= 1;
  await assert.rejects(() => C.openBytes(key, header.id, { ...rec, ct: C.toB64(flipped) }), (e) => e.code === 'corrupt');
});

test('a tampered header is refused', async () => {
  const { header } = await C.createHeader('correct horse battery', { iterations: IT });
  assert.throws(() => C.validateHeader({ ...header, kdf: { ...header.kdf, iterations: 10 } }), (e) => e.code === 'corrupt');
  assert.throws(() => C.validateHeader({ ...header, format: 'x' }), (e) => e.code === 'corrupt');
  await assert.rejects(() => C.openHeader({ ...header, id: 'swapped' }, 'correct horse battery'), (e) => e.code === 'wrong_passphrase');
});

test('rewrap changes the passphrase and keeps records readable', async () => {
  const { header, key } = await C.createHeader('first passphrase!!', { iterations: IT });
  const rec = await C.sealJson(key, header.id, 'x', 'case', [1, 2]);
  const { header: h2, key: k2 } = await C.rewrapHeader(header, 'first passphrase!!', 'second passphrase!!');
  assert.notEqual(h2.kdf.salt, header.kdf.salt);
  assert.deepEqual(await C.openJson(k2, h2.id, rec), [1, 2]);
  await assert.rejects(() => C.openHeader(h2, 'first passphrase!!'), (e) => e.code === 'wrong_passphrase');
  await assert.rejects(() => C.rewrapHeader(header, 'wrong passphrase!!', 'third passphrase!!'), (e) => e.code === 'wrong_passphrase');
});

test('backup verifies with the passphrase and detects missing or extra records', async () => {
  const { header, key } = await C.createHeader('correct horse battery', { iterations: IT });
  const records = [await C.sealJson(key, header.id, 'index', 'index', { files: [] }), await C.sealBytes(key, header.id, 'blob:f', 'file', new Uint8Array([9]))];
  const backup = await C.buildBackup(key, header, records);
  const ok = await C.verifyBackup(JSON.stringify(backup), 'correct horse battery');
  assert.equal(ok.records.length, 2);
  await assert.rejects(() => C.verifyBackup(backup, 'not the passphrase'), (e) => e.code === 'wrong_passphrase');
  await assert.rejects(() => C.verifyBackup({ ...backup, records: records.slice(0, 1) }, 'correct horse battery'), (e) => e.code === 'corrupt');
  const extra = await C.sealBytes(key, header.id, 'blob:g', 'file', new Uint8Array([7]));
  await assert.rejects(() => C.verifyBackup({ ...backup, records: [...records, extra] }, 'correct horse battery'), (e) => e.code === 'corrupt');
  await assert.rejects(() => C.verifyBackup('{"not":"a backup"}', 'correct horse battery'), (e) => e.code === 'bad_backup');
  await assert.rejects(() => C.verifyBackup('not json', 'correct horse battery'), (e) => e.code === 'bad_backup');
});

test('base64 helpers handle large binary data', () => {
  const big = new Uint8Array(200_000).map((_, i) => i % 256);
  assert.deepEqual(C.fromB64(C.toB64(big)), big);
});
