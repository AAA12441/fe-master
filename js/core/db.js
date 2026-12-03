// IndexedDB の薄いラッパー。ストア: kv（設定等）, cards（記憶状態）, logs（解答履歴）, mocks（模擬試験）
const NAME = 'fe-master', VERSION = 1;
let dbp;
function open() {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result; // 既存ストアは消さない（アップデートで履歴を失わないため、追加のみ行う）
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('logs')) db.createObjectStore('logs', { keyPath: 'n', autoIncrement: true });
      if (!db.objectStoreNames.contains('mocks')) db.createObjectStore('mocks', { keyPath: 'n', autoIncrement: true });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode); const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
export const db = {
  get: (s, k) => tx(s, 'readonly', o => o.get(k)),
  all: s => tx(s, 'readonly', o => o.getAll()),
  put: (s, v, k) => tx(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k)),
  clear: s => tx(s, 'readwrite', o => o.clear()),
  bulk: (s, items) => tx(s, 'readwrite', o => { items.forEach(v => o.put(v)); })
};
