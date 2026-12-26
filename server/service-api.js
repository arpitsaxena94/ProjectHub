import { createHash, randomBytes } from 'node:crypto';
import express from 'express';

const hashToken = value => createHash('sha256').update(String(value)).digest('hex');
const validDate = value => typeof value === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? value : null;
const allowedProjectStatus = new Set(['planning','active','on_hold','completed','archived']);
const allowedPriority = new Set(['low','medium','high','critical']);
const allowedTaskStatus = new Set(['todo','in_progress','review','done','cancelled']);

export async function registerProjectHubServiceApi({ app, pool, auth, asyncRoute, clean }) {
  await pool.query(`create table if not exists projecthub_service_tokens (
    id uuid primary key default gen_random_uuid(),
    user_id text not null,
    name varchar(120) not null,
    token_hash char(64) not null unique,
    created_at timestamptz not null default now(),
    last_used_at timestamptz,
    revoked_at timestamptz
  )`);
  await pool.query(`create table if not exists projecthub_external_project_links (
    id bigserial primary key,
    owner_id text not null,
    source varchar(80) not null,
    external_project_key varchar(180) not null,
    project_id uuid not null references projects(id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id,source,external_project_key)
  )`);
  await pool.query(`create table if not exists projecthub_external_task_links (
    id bigserial primary key,
    owner_id text not null,
    source varchar(80) not null,
    external_project_key varchar(180) not null,
    external_task_key varchar(180) not null,
    task_id uuid not null references project_tasks(id) on delete cascade,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id,source,external_project_key,external_task_key)
  )`);

  // Token management stays behind the user's normal ProjectHub login.
  app.get('/api/service-tokens', auth, asyncRoute(async (req, res) => {
    const q = await pool.query(
      'select id,name,created_at,last_used_at,revoked_at from projecthub_service_tokens where user_id=$1 order by created_at desc',
      [req.userId]
    );
    res.json({ items: q.rows });
  }));

  app.post('/api/service-tokens', auth, asyncRoute(async (req, res) => {
    const name = clean(req.body?.name) || 'ProjectHub service';
    if (name.length > 120) return res.status(400).json({ error: 'Token name must be 120 characters or fewer.' });
    const token = 'phs_' + randomBytes(32).toString('base64url');
    const q = await pool.query(
      'insert into projecthub_service_tokens(user_id,name,token_hash) values($1,$2,$3) returning id,name,created_at',
      [req.userId, name, hashToken(token)]
    );
    res.status(201).json({ item: q.rows[0], token, warning: 'Copy this token now. It will not be shown again.' });
  }));

  app.delete('/api/service-tokens/:id', auth, asyncRoute(async (req, res) => {
    const q = await pool.query(
      'update projecthub_service_tokens set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null returning id',
      [req.params.id, req.userId]
    );
    if (!q.rowCount) return res.status(404).json({ error: 'Active service token not found.' });
    res.json({ revoked: true });
  }));

  const serviceAuth = async (req, res, next) => {
    try {
      const header = req.headers.authorization || '';
      if (!header.startsWith('Bearer phs_')) return res.status(401).json({ error: 'ProjectHub service token required.' });
      const q = await pool.query(
        'select id,user_id from projecthub_service_tokens where token_hash=$1 and revoked_at is null',
        [hashToken(header.slice(7))]
      );
      if (!q.rowCount) return res.status(401).json({ error: 'Service token is invalid or revoked.' });
      req.serviceTokenId = q.rows[0].id;
      req.userId = q.rows[0].user_id;
      await pool.query('update projecthub_service_tokens set last_used_at=now() where id=$1', [req.serviceTokenId]);
      next();
    } catch (error) {
      next(error);
    }
  };

  const router = express.Router();
  router.get('/health', (req, res) => res.json({ ok: true, service: 'ProjectHub Service API' }));

  router.post('/sync', asyncRoute(async (req, res) => {
    const body = req.body || {};
    const project = body.project || {};
    const externalProjectKey = clean(project.external_key);
    const projectName = clean(project.name);
    const source = (clean(body.source) || 'external-app').toLowerCase();
    const tasks = Array.isArray(body.tasks) ? body.tasks.slice(0, 250) : [];
    if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(source)) return res.status(400).json({ error: 'Invalid source identifier.' });
    if (!externalProjectKey || externalProjectKey.length > 180 || !projectName) {
      return res.status(400).json({ error: 'Project external_key and name are required.' });
    }
    if (tasks.some(t => !clean(t?.external_key) || clean(t.external_key).length > 180 || !clean(t.title))) {
      return res.status(400).json({ error: 'Every task needs an external_key and title.' });
    }

    const status = allowedProjectStatus.has(clean(project.status)) ? clean(project.status) : 'active';
    const priority = allowedPriority.has(clean(project.priority)) ? clean(project.priority) : 'medium';
    const progress = Number.isFinite(Number(project.progress)) ? Math.max(0, Math.min(100, Math.round(Number(project.progress)))) : 0;
    const health = ['on_track','at_risk','off_track','blocked'].includes(clean(project.health)) ? clean(project.health) : 'on_track';
    const client = await pool.connect();
    let projectId;
    let createdTasks = 0;
    let updatedTasks = 0;
    try {
      await client.query('begin');
      const link = await client.query(
        'select project_id from projecthub_external_project_links where owner_id=$1 and source=$2 and external_project_key=$3 for update',
        [req.userId, source, externalProjectKey]
      );
      if (link.rowCount) {
        projectId = link.rows[0].project_id;
        await client.query(`update projects set name=$1,description=$2,category=$3,status=$4,health=$5,priority=$6,progress=$7,
          live_url=$8,staging_url=$9,apk_url=$10,current_version=coalesce($11,current_version),
          testing_status=coalesce($12,testing_status),production_status=coalesce($13,production_status),
          test_passed=coalesce($14,test_passed),test_failed=coalesce($15,test_failed),
          build_count=coalesce($16,build_count),failed_build_count=coalesce($17,failed_build_count),
          release_count=coalesce($18,release_count),updated_at=now() where id=$19 and owner_id=$20`,
          [projectName,clean(project.description)||'',clean(project.category)||'Development',status,health,priority,progress,
            clean(project.live_url),clean(project.staging_url),clean(project.apk_url),clean(project.current_version),
            clean(project.testing_status),clean(project.production_status),
            Number.isInteger(project.test_passed)?Math.max(0,project.test_passed):null,
            Number.isInteger(project.test_failed)?Math.max(0,project.test_failed):null,
            Number.isInteger(project.build_count)?Math.max(0,project.build_count):null,
            Number.isInteger(project.failed_build_count)?Math.max(0,project.failed_build_count):null,
            Number.isInteger(project.release_count)?Math.max(0,project.release_count):null,projectId,req.userId]);
      } else {
        let existing = null;
        const repo = clean(project.github_repo_full_name);
        if (repo && /^[^/]+\\/[^/]+$/.test(repo)) {
          const found = await client.query('select id from projects where owner_id=$1 and github_repo_full_name=$2 limit 1', [req.userId, repo]);
          existing = found.rows[0]?.id || null;
        }
        if (existing) {
          projectId = existing;
          await client.query(`update projects set name=$1,description=$2,category=$3,status=$4,health=$5,priority=$6,progress=$7,
            github_repo_full_name=coalesce($8,github_repo_full_name),github_url=coalesce($9,github_url),
            live_url=$10,staging_url=$11,apk_url=$12,current_version=coalesce($13,current_version),updated_at=now()
            where id=$14 and owner_id=$15`,
            [projectName,clean(project.description)||'',clean(project.category)||'Development',status,health,priority,progress,
              repo,clean(project.github_url),clean(project.live_url),clean(project.staging_url),clean(project.apk_url),
              clean(project.current_version),projectId,req.userId]);
        } else {
          const inserted = await client.query(`insert into projects
            (owner_id,name,description,category,status,health,priority,progress,github_repo_full_name,github_url,
             github_default_branch,live_url,staging_url,apk_url,current_version,testing_status,production_status,
             test_passed,test_failed,build_count,failed_build_count,release_count)
            values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,coalesce($15,'1.0.0'),
             coalesce($16,'unknown'),coalesce($17,'unknown'),coalesce($18,0),coalesce($19,0),coalesce($20,0),coalesce($21,0),coalesce($22,0))
            returning id`,
            [req.userId,projectName,clean(project.description)||'',clean(project.category)||'Development',status,health,priority,progress,
              repo,clean(project.github_url),clean(project.github_default_branch),clean(project.live_url),clean(project.staging_url),
              clean(project.apk_url),clean(project.current_version),clean(project.testing_status),clean(project.production_status),
              Number.isInteger(project.test_passed)?Math.max(0,project.test_passed):null,
              Number.isInteger(project.test_failed)?Math.max(0,project.test_failed):null,
              Number.isInteger(project.build_count)?Math.max(0,project.build_count):null,
              Number.isInteger(project.failed_build_count)?Math.max(0,project.failed_build_count):null,
              Number.isInteger(project.release_count)?Math.max(0,project.release_count):null]);
          projectId = inserted.rows[0].id;
        }
        await client.query(
          'insert into projecthub_external_project_links(owner_id,source,external_project_key,project_id) values($1,$2,$3,$4) on conflict(owner_id,source,external_project_key) do update set project_id=excluded.project_id,updated_at=now()',
          [req.userId, source, externalProjectKey, projectId]
        );
      }

      for (const task of tasks) {
        const taskKey = clean(task.external_key);
        const taskTitle = clean(task.title);
        const taskStatus = allowedTaskStatus.has(clean(task.status)) ? clean(task.status) : 'todo';
        const taskPriority = allowedPriority.has(clean(task.priority)) ? clean(task.priority) : 'medium';
        const taskLink = await client.query(
          'select task_id from projecthub_external_task_links where owner_id=$1 and source=$2 and external_project_key=$3 and external_task_key=$4 for update',
          [req.userId, source, externalProjectKey, taskKey]
        );
        if (taskLink.rowCount) {
          await client.query(`update project_tasks set title=$1,description=$2,priority=$3,status=$4,start_date=$5,due_date=$6,updated_at=now()
            where id=$7 and project_id=$8`,
            [taskTitle,clean(task.description)||'',taskPriority,taskStatus,validDate(task.start_date),validDate(task.due_date),taskLink.rows[0].task_id,projectId]);
          updatedTasks++;
        } else {
          const inserted = await client.query(`insert into project_tasks(project_id,title,description,priority,status,start_date,due_date)
            values($1,$2,$3,$4,$5,$6,$7) returning id`,
            [projectId,taskTitle,clean(task.description)||'',taskPriority,taskStatus,validDate(task.start_date),validDate(task.due_date)]);
          await client.query(`insert into projecthub_external_task_links(owner_id,source,external_project_key,external_task_key,task_id)
            values($1,$2,$3,$4,$5) on conflict(owner_id,source,external_project_key,external_task_key)
            do update set task_id=excluded.task_id,updated_at=now()`,
            [req.userId,source,externalProjectKey,taskKey,inserted.rows[0].id]);
          createdTasks++;
        }
      }
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
    res.json({ ok: true, project_id: projectId, tasks_created: createdTasks, tasks_updated: updatedTasks, tasks_received: tasks.length });
  }));

  app.use('/api/service/v1', serviceAuth, router);
}
