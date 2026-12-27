// IndexedDB storage for the vault. Holds only the header (wrapped key, salt, iteration count) and
// encrypted records. Never stores a passphrase or an unwrapped key.
const DB_NAME = 'viraasat-vault';
const DB_VERSION = 1;

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export class IdbAdapter {
  constructor(name = DB_NAME) {
    this.name = name;
    this.dbp = null;
  }

  static available() {
    return typeof indexedDB !== 'undefined';
  }

  db() {
    if (!this.dbp) {
      this.dbp = new Promise((resolve, reject) => {
        const open = indexedDB.open(this.name, DB_VERSION);
        open.onupgradeneeded = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
        };
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
        open.onblocked = () => reject(new Error('The vault is open in another tab that needs closing first.'));
      });
    }
    return this.dbp;
  }

  async tx(stores, mode, fn) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      let out;
      Promise.resolve(fn(t)).then((v) => (out = v), reject);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Storage was interrupted.'));
    });
  }

  getHeader() {
    return this.tx(['meta'], 'readonly', (t) => req(t.objectStore('meta').get('header')).then((h) => h || null));
  }

  setHeader(h) {
    return this.tx(['meta'], 'readwrite', (t) => req(t.objectStore('meta').put(h, 'header')));
  }

  getRecord(id) {
    return this.tx(['records'], 'readonly', (t) => req(t.objectStore('records').get(id)).then((r) => r || null));
  }

  putRecord(rec) {
    return this.tx(['records'], 'readwrite', (t) => req(t.objectStore('records').put(rec)));
  }

  deleteRecord(id) {
    return this.tx(['records'], 'readwrite', (t) => req(t.objectStore('records').delete(id)));
  }

  listRecords() {
    return this.tx(['records'], 'readonly', (t) => req(t.objectStore('records').getAll()));
  }

  /** Replace everything in one transaction, so a restore either fully lands or leaves the old vault. */
  replaceAll(header, records) {
    return this.tx(['meta', 'records'], 'readwrite', (t) => {
      const meta = t.objectStore('meta');
      const recs = t.objectStore('records');
      meta.clear();
      recs.clear();
      meta.put(header, 'header');
      for (const r of records) recs.put(r);
    });
  }

  clear() {
    return this.tx(['meta', 'records'], 'readwrite', (t) => {
      t.objectStore('meta').clear();
      t.objectStore('records').clear();
    });
  }
}
