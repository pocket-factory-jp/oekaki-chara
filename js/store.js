// キャラの保存。端末の中（IndexedDB）だけに置き、どこにも送らない。
const DB = 'oekaki-chara', STORE = 'chars';
let dbp = null;
let memory = null; // IndexedDBが使えないとき用（ページを閉じると消える）

function open() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(() => { memory = new Map(); return null; });
  }
  return dbp;
}

function tx(mode, fn) {
  return open().then((db) => {
    if (!db) return fn(null);
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req && req.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  });
}

export const isTemporary = () => memory !== null;
export const getAll = () => tx('readonly', (s) => (s ? s.getAll() : { result: [...memory.values()] }))
  .then((r) => (Array.isArray(r) ? r : r.result).sort((a, b) => a.createdAt - b.createdAt));
export const put = (c) => tx('readwrite', (s) => (s ? s.put(c) : void memory.set(c.id, c)));
export const remove = (id) => tx('readwrite', (s) => (s ? s.delete(id) : void memory.delete(id)));
