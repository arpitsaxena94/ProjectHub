import { PGlite } from '@electric-sql/pglite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

function mutex() {
 let tail = Promise.resolve();
 return async fn => {
  let release;
  const previous = tail;
  tail = new Promise(resolve => { release = resolve; });
  await previous;
  try { return await fn(); } finally { release(); }
 };
}
function normalize(result) {
 return { ...result, rows: result.rows || [], rowCount: Number.isInteger(result.affectedRows) ? result.affectedRows : (result.rows || []).length };
}
export async function createLocalPool() {
 const dataDir = path.resolve(process.env.LOCAL_DATA_DIR || './data/projecthub-db');
 await mkdir(dataDir, { recursive: true });
 const keyPath = path.join(dataDir, 'auth-secret.key');
 let secret;
 try { secret = (await readFile(keyPath, 'utf8')).trim(); }
 catch { secret = randomBytes(48).toString('hex'); await writeFile(keyPath, secret, { flag: 'wx', mode: 0o600 }); }
 const db = new PGlite(dataDir);
 await db.waitReady;
 const schema = await readFile(new URL('./local-schema.sql', import.meta.url), 'utf8');
 await db.exec(schema);
 const runExclusive = mutex();
 const pool = {
  query: (sql, params = []) => runExclusive(async () => normalize(await db.query(sql, params))),
  connect: async () => {
   let released = false;
   let unlock;
   await runExclusive(async () => {
    // Hold the serialized connection until release; transaction statements cannot interleave.
    let done;
    const gate = new Promise(resolve => { done = resolve; });
    unlock = done;
    const previous = pool._held;
    pool._held = gate;
    if (previous) await previous;
   });
   return {
    query: async (sql, params = []) => normalize(await db.query(sql, params)),
    release: () => { if (!released) { released = true; unlock?.(); } }
   };
  },
  end: () => db.close()
 };
 return { pool, localAuthSecret: secret };
}
