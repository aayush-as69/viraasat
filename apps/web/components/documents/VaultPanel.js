'use client';
// The document vault on this device. Files are encrypted in the browser with a key made from the passphrase;
// the passphrase and key never leave the device, and there is no way to recover a forgotten passphrase.
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { fileBytes, getShared, requestPersistence, setShared, useVault, vaultSupported } from '@/lib/vault-client';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/vault-crypto';
import { formatDate } from '@/lib/format';

function errText(t, e) {
  const code = e?.code || 'unknown';
  const k = `documents.vault.error.${code}`;
  const s = t(k);
  return s === k ? t('documents.vault.error.unknown') : s;
}

function sizeText(n) {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function UnlockForm({ onUnlocked }) {
  const { t } = useI18n();
  const { vault } = useVault();
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="stack"
      style={{ '--space': '8px' }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await vault.unlock(pass);
          setPass('');
          onUnlocked?.();
        } catch (er) {
          setError(errText(t, er));
        } finally {
          setBusy(false);
        }
      }}
    >
      {vault?.lockedReason === 'inactivity' ? <p className="notice small">{t('documents.vault.locked_inactive')}</p> : null}
      <label htmlFor="vault-pass">{t('documents.vault.passphrase')}</label>
      <input id="vault-pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn primary" disabled={busy || !pass}>
        {busy ? t('documents.vault.unlocking') : t('documents.vault.unlock')}
      </button>
    </form>
  );
}

function CreateForm() {
  const { t } = useI18n();
  const { vault } = useVault();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const short = a.length > 0 && a.length < MIN_PASSPHRASE_LENGTH;
  return (
    <form
      className="stack"
      style={{ '--space': '8px' }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (a !== b) return setError(t('documents.vault.mismatch'));
        setBusy(true);
        setError('');
        try {
          await vault.create(a);
          await requestPersistence();
          setA('');
          setB('');
        } catch (er) {
          setError(errText(t, er));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>{t('documents.vault.create_lead')}</p>
      <label htmlFor="vp1">{t('documents.vault.new_passphrase')}</label>
      <p id="vp1-help" className="small muted">
        {t('documents.vault.passphrase_help', { n: MIN_PASSPHRASE_LENGTH })}
      </p>
      <input id="vp1" type="password" autoComplete="new-password" aria-describedby="vp1-help" value={a} onChange={(e) => setA(e.target.value)} />
      {short ? <p className="small error-text">{t('documents.vault.too_short', { n: MIN_PASSPHRASE_LENGTH })}</p> : null}
      <label htmlFor="vp2">{t('documents.vault.repeat_passphrase')}</label>
      <input id="vp2" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} />
      <label className="choice-inline">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
        {t('documents.vault.no_recovery_ack')}
      </label>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn primary" disabled={busy || !ack || a.length < MIN_PASSPHRASE_LENGTH || !b}>
        {busy ? t('documents.vault.creating') : t('documents.vault.create')}
      </button>
    </form>
  );
}

function RestoreForm() {
  const { t } = useI18n();
  const { vault, status } = useVault();
  const [file, setFile] = useState(null);
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <details className="card quiet">
      <summary>{t('documents.vault.restore_h')}</summary>
      <form
        className="stack"
        style={{ '--space': '8px' }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg('');
          try {
            const json = await file.text();
            await vault.restoreBackup(json, pass);
            setMsg(t('documents.vault.restored'));
          } catch (er) {
            setMsg(errText(t, er));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="small">{status === 'none' ? t('documents.vault.restore_lead') : t('documents.vault.restore_replace')}</p>
        <label>
          {t('documents.vault.backup_file')}
          <input type="file" accept="application/json,.json" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <label>
          {t('documents.vault.backup_passphrase')}
          <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
        </label>
        {msg ? <p role="status">{msg}</p> : null}
        <button type="submit" className="btn" disabled={busy || !file || !pass}>
          {t('documents.vault.restore')}
        </button>
      </form>
    </details>
  );
}

function FileRow({ f, items, onError }) {
  const { t, pick, locale } = useI18n();
  const { vault } = useVault();
  const [confirm, setConfirm] = useState(false);
  const [url, setUrl] = useState('');
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  const view = async () => {
    try {
      const bytes = await vault.readFile(f.id);
      setUrl(URL.createObjectURL(new Blob([bytes], { type: f.type })));
    } catch (e) {
      onError(e);
    }
  };
  const nameOf = (key) => pick(items.find((i) => i.key === key)?.name) || t('documents.vault.unknown_item');
  return (
    <li className="card stack" style={{ '--space': '8px' }}>
      <div className="doc-text-head">
        <strong style={{ overflowWrap: 'anywhere' }}>{f.name}</strong>
        <span className="small muted">
          {sizeText(f.size)} · {formatDate(f.addedAt, locale)}
        </span>
      </div>
      {f.links.length ? (
        <p className="small" style={{ margin: 0 }}>
          {t('documents.vault.linked_to')} {f.links.map(nameOf).join(', ')}
        </p>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          {t('documents.vault.not_linked')}
        </p>
      )}
      {items.length ? (
        <label>
          {t('documents.vault.link_label')}
          <select
            value=""
            onChange={async (e) => {
              const key = e.target.value;
              if (!key) return;
              try {
                if (f.links.includes(key)) await vault.unlink(f.id, key);
                else await vault.link(f.id, key);
              } catch (er) {
                onError(er);
              }
            }}
          >
            <option value="">{t('documents.vault.choose_item')}</option>
            {items.map((i) => (
              <option key={i.key} value={i.key}>
                {f.links.includes(i.key) ? '✓ ' : ''}
                {pick(i.name)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="row">
        <button type="button" className="btn" onClick={view}>
          {t('documents.vault.view')}
        </button>
        {!confirm ? (
          <button type="button" className="btn ghost" onClick={() => setConfirm(true)}>
            {t('documents.vault.delete')}
          </button>
        ) : (
          <>
            <button type="button" className="btn danger" onClick={() => vault.deleteFile(f.id).catch(onError)}>
              {t('documents.vault.delete_confirm')}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>
              {t('common.cancel')}
            </button>
          </>
        )}
      </div>
      {url ? (
        <div className="stack" style={{ '--space': '6px' }}>
          {f.type === 'application/pdf' ? (
            <object data={url} type="application/pdf" className="visit-preview" aria-label={f.name}>
              <a href={url} download={f.name}>
                {t('documents.vault.download')}
              </a>
            </object>
          ) : (
            // A decrypted file is shown from a short-lived blob URL, which next/image cannot load.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={t('documents.vault.image_alt', { name: f.name })} style={{ maxWidth: '100%', transform: `rotate(${f.rotation || 0}deg)` }} />
          )}
          <button type="button" className="btn ghost small" onClick={() => (URL.revokeObjectURL(url), setUrl(''))}>
            {t('common.close')}
          </button>
        </div>
      ) : null}
    </li>
  );
}

export default function VaultPanel() {
  const { t } = useI18n();
  const { state, dispatch } = useCase();
  const { vault, status } = useVault();
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [wipe, setWipe] = useState(false);
  const pending = getShared().pendingLink;
  const items = useMemo(() => {
    const seen = new Map();
    for (const r of state.plan?.results || []) for (const i of r.checklist || []) if (!seen.has(i.key)) seen.set(i.key, i);
    return [...seen.values()];
  }, [state.plan]);
  const onError = (e) => setError(errText(t, e));

  if (status === 'unsupported') return <p className="notice warn">{t('documents.vault.unsupported')}</p>;
  if (status === 'loading') return <p role="status">{t('common.loading')}</p>;
  if (status === 'error') return <p className="notice error">{t('documents.vault.error.corrupt')}</p>;
  if (status === 'none')
    return (
      <div className="stack">
        <CreateForm />
        <RestoreForm />
      </div>
    );
  if (status === 'locked')
    return (
      <div className="stack">
        <UnlockForm />
        <details className="card quiet">
          <summary>{t('documents.vault.forgot')}</summary>
          <p className="small">{t('documents.vault.forgot_body')}</p>
          {!wipe ? (
            <button type="button" className="btn ghost" onClick={() => setWipe(true)}>
              {t('documents.vault.wipe')}
            </button>
          ) : (
            <button type="button" className="btn danger" onClick={() => vault.destroy()}>
              {t('documents.vault.wipe_confirm')}
            </button>
          )}
        </details>
      </div>
    );

  const files = vault.listFiles();
  const add = async (e) => {
    const list = [...(e.target.files || [])];
    e.target.value = '';
    setAdding(true);
    setError('');
    try {
      for (const file of list) {
        const meta = await vault.addFile({ name: file.name, bytes: await fileBytes(file), claimedType: file.type });
        if (pending?.key) {
          await vault.link(meta.id, pending.key);
          dispatch({ type: 'SET_STATUS', key: pending.key, status: { state: 'attached' } });
        }
      }
      if (pending) setShared({ pendingLink: null });
    } catch (er) {
      onError(er);
    } finally {
      setAdding(false);
    }
  };
  const backup = async () => {
    try {
      const json = await vault.exportBackup();
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `viraasat-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (er) {
      onError(er);
    }
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="badge" style={{ margin: 0 }}>
          {t('documents.vault.unlocked')}
        </p>
        <button type="button" className="btn ghost" onClick={() => vault.lock('manual')}>
          {t('documents.vault.lock')}
        </button>
      </div>
      {pending ? <p className="notice">{t('documents.vault.adding_for', { name: pending.name })}</p> : null}
      <label className="btn primary" style={{ alignSelf: 'flex-start' }}>
        {adding ? t('documents.vault.adding') : t('documents.vault.add')}
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={add} disabled={adding} />
      </label>
      <p className="small muted">{t('documents.vault.add_help')}</p>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {files.length === 0 ? <p className="muted">{t('documents.vault.empty')}</p> : null}
      <ul className="list-plain stack">
        {files.map((f) => (
          <FileRow key={f.id} f={f} items={items} onError={onError} />
        ))}
      </ul>
      <section className="card quiet stack">
        <h2 className="section-title">{t('documents.vault.case_h')}</h2>
        <label className="choice-inline">
          <input type="checkbox" checked={state.save === 'device'} onChange={(e) => dispatch({ type: 'SLICE', slice: 'save', value: e.target.checked ? 'device' : 'memory' })} disabled={!state.facts} />
          {t('documents.vault.save_case')}
        </label>
        <p className="small muted">{t('documents.vault.save_case_help')}</p>
        <label>
          {t('documents.vault.autolock')}
          <select value={vault.autoLockMs} onChange={(e) => vault.setAutoLock(Number(e.target.value)).catch(onError)}>
            {[2, 5, 15, 30].map((m) => (
              <option key={m} value={m * 60000}>
                {t('documents.vault.minutes', { n: m })}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" onClick={backup}>
          {t('documents.vault.backup')}
        </button>
        <p className="small muted">{t('documents.vault.backup_help')}</p>
      </section>
      <RestoreForm />
      <details className="card quiet">
        <summary>{t('documents.vault.wipe_h')}</summary>
        <p className="small">{t('documents.vault.wipe_body')}</p>
        {!wipe ? (
          <button type="button" className="btn ghost" onClick={() => setWipe(true)}>
            {t('documents.vault.wipe')}
          </button>
        ) : (
          <button type="button" className="btn danger" onClick={() => (vault.destroy(), dispatch({ type: 'SLICE', slice: 'save', value: 'memory' }))}>
            {t('documents.vault.wipe_confirm')}
          </button>
        )}
      </details>
    </div>
  );
}
