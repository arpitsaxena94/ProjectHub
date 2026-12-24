import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createLocalPool } from './local-db.js';

const root = await mkdtemp(path.join(tmpdir(), 'projecthub-local-db-'));
process.env.LOCAL_DATA_DIR = root;
let pool;
try {
  ({ pool } = await createLocalPool());
  const user = await pool.query(
    'insert into local_users(email,name,password_hash,password_salt) values($1,$2,$3,$4) returning id',
    ['local-test@example.invalid', 'Local Test', 'hash-placeholder', 'salt-placeholder']
  );
  const project = await pool.query(
    'insert into projects(owner_id,name) values($1,$2) returning id',
    [user.rows[0].id, 'Local database smoke test']
  );
  await pool.query(
    'insert into project_tasks(project_id,title) values($1,$2)',
    [project.rows[0].id, 'Task persistence test']
  );
  await pool.query(
    'insert into project_milestones(project_id,title) values($1,$2)',
    [project.rows[0].id, 'Milestone persistence test']
  );
  await pool.end();
  pool = null;

  ({ pool } = await createLocalPool());
  const check = await pool.query(
    'select p.name, (select count(*)::int from project_tasks t where t.project_id=p.id) as tasks, (select count(*)::int from project_milestones m where m.project_id=p.id) as milestones from projects p where p.owner_id=$1',
    [user.rows[0].id]
  );
  if (check.rowCount !== 1 || check.rows[0].tasks !== 1 || check.rows[0].milestones !== 1) {
    throw new Error('Local database persistence check failed.');
  }
  console.log('ProjectHub local database smoke test passed: account, project, task and milestone persisted.');
} finally {
  if (pool) await pool.end();
  await rm(root, { recursive: true, force: true });
}
