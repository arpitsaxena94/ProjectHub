import { PGlite } from '@electric-sql/pglite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

function createMutex() {
 let tail = Promise.resolve();
 return async function acquire() {
  let release;
  const previous = tail;
  tail = new Promise(resolve => { release = resolve; });
  await previous;
  return release;
 };
}
function normalize(result) {
 return { ...result, rows: result.rows || [], rowCount: Number.isInteger(result.rowCount) ? result.rowCount : (Number.isInteger(result.affectedRows) ? result.affectedRows : (result.rows || []).length) };
}
export async function createLocalPool() {
 const dataRoot = path.resolve(process.env.LOCAL_DATA_DIR || './data/projecthub-db');
 const dataDir = path.join(dataRoot, 'database');
 await mkdir(dataDir, { recursive: true });
 const keyPath = path.join(dataRoot, 'auth-secret.key');
 let secret;
 try { secret = (await readFile(keyPath, 'utf8')).trim(); }
 catch { secret = randomBytes(48).toString('hex'); await writeFile(keyPath, secret, { flag: 'wx', mode: 0o600 }); }
 const db = new PGlite(dataDir);
 await db.waitReady;
 const schema = await readFile(new URL('./local-schema.sql', import.meta.url), 'utf8');
 await db.exec(schema);
 const acquire = createMutex();
 const pool = {
  query: async (sql, params = []) => {
   const release = await acquire();
   try { return normalize(await db.query(sql, params)); } finally { release(); }
  },
  connect: async () => {
   const release = await acquire();
   let released = false;
   return {
    query: async (sql, params = []) => normalize(await db.query(sql, params)),
    release: () => { if (!released) { released = true; release(); } }
   };
  },
  end: () => db.close()
 };
 return { pool, localAuthSecret: secret };
}
