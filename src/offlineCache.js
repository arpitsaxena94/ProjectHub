const DB_NAME = 'projecthub-local-cache';
const STORE = 'workspace-snapshots';
function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB is unavailable'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'userId' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local cache'));
  });
}
export async function readWorkspaceCache(userId) {
  if (!userId) return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(userId);
    request.onsuccess = () => { const value = request.result || null; db.close(); resolve(value); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Could not read local cache')); };
    db.onclose = () => {};
  });
}
export async function writeWorkspaceCache(userId, data) {
  if (!userId) return null;
  const db = await openDb();
  const record = { userId, savedAt: new Date().toISOString(), data };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => { db.close(); resolve(record); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not save local cache')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Local cache write was cancelled')); };
  });
}
