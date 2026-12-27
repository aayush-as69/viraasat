// Vault behaviour on top of the crypto core: files, links, saved case, auto-lock, backup and restore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const { Vault, MemoryAdapter, sniffType } = await import('../../lib/vault.js');
const IT = 2000;
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

function fakeTimers() {
  const t = { pending: new Map(), seq: 0 };
  t.setTimeout = (fn, ms) => {
    const id = ++t.seq;
    t.pending.set(id, { fn, ms });
    return id;
  };
  t.clearTimeout = (id) => t.pending.delete(id);
  t.fire = () => {
    for (const [id, p] of [...t.pending]) {
      t.pending.delete(id);
      p.fn();
    }
  };
  return t;
}

async function newVault(adapter = new MemoryAdapter(), timers = fakeTimers()) {
  const v = new Vault({ adapter, iterations: IT, timers });
  await v.init();
  return { v, adapter, timers };
}

test('create, add a file, lock, unlock and read it back', async () => {
  const { v, adapter } = await newVault();
  assert.equal(v.status(), 'none');
  await v.create('family passphrase 1');
  assert.equal(v.status(), 'unlocked');
  const f = await v.addFile({ name: 'death-cert.pdf', bytes: PDF });
  assert.equal(f.type, 'application/pdf');
  assert.equal(f.sha256.length, 64);
  // Nothing readable is stored: no file name, no bytes.
  const stored = JSON.stringify(await adapter.listRecords()) + JSON.stringify(await adapter.getHeader());
  assert.ok(!stored.includes('death-cert'));
  assert.ok(!stored.includes('%PDF'));
  v.lock();
  assert.equal(v.status(), 'locked');
  assert.throws(() => v.listFiles(), (e) => e.code === 'locked');
  await v.unlock('family passphrase 1');
  assert.deepEqual(await v.readFile(f.id), PDF);
  assert.equal(v.listFiles()[0].name, 'death-cert.pdf');
});

test('a second Vault on the same storage opens with the passphrase only', async () => {
  const { v, adapter } = await newVault();
  await v.create('family passphrase 1');
  await v.addFile({ name: 'a.png', bytes: PNG });
  const { v: v2 } = await newVault(adapter);
  assert.equal(v2.status(), 'locked');
  await assert.rejects(() => v2.unlock('family passphrase 2'), (e) => e.code === 'wrong_passphrase');
  assert.equal(v2.status(), 'locked');
  await v2.unlock('family passphrase 1');
  assert.equal(v2.listFiles().length, 1);
});

test('file type comes from the content, not the name', async () => {
  const { v } = await newVault();
  await v.create('family passphrase 1');
  await assert.rejects(() => v.addFile({ name: 'x.pdf', bytes: new TextEncoder().encode('<html>') }), (e) => e.code === 'unsupported_type');
  await assert.rejects(() => v.addFile({ name: 'x.pdf', bytes: new Uint8Array() }), (e) => e.code === 'empty');
  assert.equal(sniffType(PNG), 'image/png');
  assert.equal(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
});

test('link, unlink, rotate, replace and delete', async () => {
  const { v } = await newVault();
  await v.create('family passphrase 1');
  const f = await v.addFile({ name: 'id.png', bytes: PNG });
  await v.link(f.id, 'claimant-photo-id|p_mother');
  await v.link(f.id, 'claimant-photo-id|p_mother');
  assert.deepEqual(v.getFile(f.id).links, ['claimant-photo-id|p_mother']);
  assert.equal(v.filesFor('claimant-photo-id|p_mother').length, 1);
  await v.updateFile(f.id, { rotation: 450, docType: 'claimant-photo-id', sha256: 'nope' });
  assert.equal(v.getFile(f.id).rotation, 90);
  assert.equal(v.getFile(f.id).sha256, f.sha256, 'hash cannot be overwritten by a patch');
  const r = await v.replaceFile(f.id, { name: 'id-new.pdf', bytes: PDF });
  assert.equal(r.type, 'application/pdf');
  assert.deepEqual(r.links, ['claimant-photo-id|p_mother'], 'links survive a replacement');
  assert.equal(r.history.length, 1);
  assert.equal(r.docType, null, 'a replaced file must be confirmed again');
  await v.unlink(f.id, 'claimant-photo-id|p_mother');
  assert.equal(v.filesFor('claimant-photo-id|p_mother').length, 0);
  await v.deleteFile(f.id);
  assert.equal(v.listFiles().length, 0);
  await assert.rejects(() => v.readFile(f.id), (e) => e.code === 'not_found');
});

test('saved case round trip, including a checklist snapshot', async () => {
  const { v } = await newVault();
  await v.create('family passphrase 1');
  assert.equal(await v.hasSavedCase(), false);
  const state = { facts: { revision: 2, assets: [{ id: 'a1' }] }, statuses: { 'death-certificate|p_father': { state: 'have_paper' } } };
  await v.saveCase(state, { gathering: { totals: { required: 5, prepared: 1 } }, evaluatedOn: '2026-12-26' });
  v.lock();
  await v.unlock('family passphrase 1');
  const saved = await v.loadCase();
  assert.deepEqual(saved.state, state);
  assert.equal(saved.snapshot.gathering.totals.prepared, 1);
  assert.ok(saved.savedAt);
  await v.deleteCase();
  assert.equal(await v.loadCase(), null);
});

test('automatic locking after inactivity; activity restarts the timer', async () => {
  const { v, timers } = await newVault();
  await v.create('family passphrase 1');
  assert.equal(timers.pending.size, 1);
  v.touch();
  assert.equal(timers.pending.size, 1, 'touch replaces the timer rather than adding one');
  timers.fire();
  assert.equal(v.status(), 'locked');
  assert.equal(v.lockedReason, 'inactivity');
  assert.equal(v.key, null, 'the key is dropped from memory');
});

test('backup and restore onto a fresh device', async () => {
  const { v } = await newVault();
  await v.create('family passphrase 1');
  const f = await v.addFile({ name: 'statement.pdf', bytes: PDF });
  await v.link(f.id, 'passbook-or-statement|asset:a1');
  await v.saveCase({ facts: { revision: 1 } });
  const backup = await v.exportBackup();
  assert.ok(!backup.includes('statement.pdf'));
  const { v: fresh } = await newVault();
  await assert.rejects(() => fresh.restoreBackup(backup, 'family passphrase 2'), (e) => e.code === 'wrong_passphrase');
  assert.equal(fresh.status(), 'none', 'a failed restore changes nothing');
  await fresh.restoreBackup(backup, 'family passphrase 1');
  assert.equal(fresh.status(), 'unlocked');
  assert.deepEqual(await fresh.readFile(f.id), PDF);
  assert.deepEqual(fresh.getFile(f.id).links, ['passbook-or-statement|asset:a1']);
  assert.deepEqual((await fresh.loadCase()).state, { facts: { revision: 1 } });
});

test('a damaged backup leaves the current vault untouched', async () => {
  const { v } = await newVault();
  await v.create('family passphrase 1');
  await v.addFile({ name: 'a.png', bytes: PNG });
  const backup = JSON.parse(await v.exportBackup());
  backup.records = backup.records.slice(1);
  const { v: other } = await newVault();
  await other.create('other passphrase 1');
  await other.addFile({ name: 'keep.png', bytes: PNG });
  await assert.rejects(() => other.restoreBackup(JSON.stringify(backup), 'family passphrase 1'), (e) => e.code === 'corrupt');
  assert.equal(other.listFiles()[0].name, 'keep.png');
});

test('change passphrase, then delete everything', async () => {
  const { v, adapter } = await newVault();
  await v.create('family passphrase 1');
  await v.addFile({ name: 'a.png', bytes: PNG });
  await v.changePassphrase('family passphrase 1', 'family passphrase 9');
  v.lock();
  await assert.rejects(() => v.unlock('family passphrase 1'), (e) => e.code === 'wrong_passphrase');
  await v.unlock('family passphrase 9');
  assert.equal(v.listFiles().length, 1);
  await v.destroy();
  assert.equal(v.status(), 'none');
  assert.equal(await adapter.getHeader(), null);
  assert.equal((await adapter.listRecords()).length, 0);
});

test('the auto-lock setting is kept encrypted and applies after the next unlock', async () => {
  const { v, adapter, timers } = await newVault();
  await v.create('family passphrase 1');
  await v.setAutoLock(60_000);
  assert.equal([...timers.pending.values()][0].ms, 60_000);
  const { v: v2, timers: t2 } = await newVault(adapter);
  await v2.unlock('family passphrase 1');
  assert.equal(v2.autoLockMs, 60_000);
  assert.equal([...t2.pending.values()][0].ms, 60_000);
});
