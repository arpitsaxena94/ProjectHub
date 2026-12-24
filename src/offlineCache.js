const DB_NAME = 'projecthub-local-cache';
const VERSION = 2;
const SNAPSHOTS = 'workspace-snapshots';
const MUTATIONS = 'pending-mutations';
function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB is unavailable'));
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOTS)) db.createObjectStore(SNAPSHOTS, { keyPath: 'userId' });
      if (!db.objectStoreNames.contains(MUTATIONS)) {
        const store = db.createObjectStore(MUTATIONS, { keyPath: 'mutationId' });
        store.createIndex('userId_createdAt', ['userId', 'createdAt'], { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local cache'));
  });
}
export async function readWorkspaceCache(userId) {
  if (!userId) return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(SNAPSHOTS, 'readonly').objectStore(SNAPSHOTS).get(userId);
    request.onsuccess = () => { const value = request.result || null; db.close(); resolve(value); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Could not read local cache')); };
  });
}
export async function writeWorkspaceCache(userId, data) {
  if (!userId) return null;
  const db = await openDb();
  const record = { userId, savedAt: new Date().toISOString(), data };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SNAPSHOTS, 'readwrite');
    tx.objectStore(SNAPSHOTS).put(record);
    tx.oncomplete = () => { db.close(); resolve(record); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not save local cache')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Local cache write was cancelled')); };
  });
}
export async function enqueueMutation(mutation) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MUTATIONS, 'readwrite');
    tx.objectStore(MUTATIONS).put(mutation);
    tx.oncomplete = () => { db.close(); resolve(mutation); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not queue offline change')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Offline queue write was cancelled')); };
  });
}
export async function listPendingMutations(userId) {
  if (!userId) return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MUTATIONS, 'readonly');
    const request = tx.objectStore(MUTATIONS).index('userId_createdAt').getAll(IDBKeyRange.bound([userId, ''], [userId, '\\uffff']));
    request.onsuccess = () => resolve((request.result || []).sort((a,b) => a.createdAt.localeCompare(b.createdAt)));
    request.onerror = () => reject(request.error || new Error('Could not read pending changes'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not read pending changes')); };
  });
}
export async function removePendingMutations(mutationIds) {
  if (!mutationIds?.length) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MUTATIONS, 'readwrite');
    const store = tx.objectStore(MUTATIONS);
    mutationIds.forEach(id => store.delete(id));
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Could not clear synced changes')); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error('Could not clear synced changes')); };
  });
}
