import { createHash, timingSafeEqual } from 'node:crypto';

const PROJECT_STATUSES = new Set(['planning', 'active', 'completed', 'on_hold', 'archived']);
const TASK_STATUSES = new Set(['todo', 'in_progress', 'done', 'blocked', 'cancelled']);
const PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const HEALTH = new Set(['on_track', 'at_risk', 'off_track']);

export function safeTokenEqual(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function validDate(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}
const str = (v, max, required = false) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max || (!required && (v == null || v === ''));

export function validateSyncPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'A JSON object is required.';
  if (!str(body.source, 64, true) || !/^[a-z0-9][a-z0-9._-]*$/i.test(body.source)) return 'source must be a short identifier.';
  const p = body.project;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'project is required.';
  if (!str(p.external_key, 180, true) || !str(p.name, 160, true)) return 'project.external_key and project.name are required.';
  if (!str(p.description, 5000) || !str(p.category, 40) || !str(p.github_repo_full_name, 200) || !str(p.github_url, 500) || !str(p.github_default_branch, 120) || !str(p.live_url, 500) || !str(p.testing_status, 120) || !str(p.production_status, 120)) return 'A project field exceeds its allowed length or has an invalid type.';
  if (p.status != null && !PROJECT_STATUSES.has(p.status)) return 'project.status is invalid.';
  if (p.priority != null && !PRIORITIES.has(p.priority)) return 'project.priority is invalid.';
  if (p.health != null && !HEALTH.has(p.health)) return 'project.health is invalid.';
  if (p.progress != null && (!Number.isInteger(p.progress) || p.progress < 0 || p.progress > 100)) return 'project.progress must be an integer from 0 to 100.';
  for (const k of ['test_passed', 'test_failed', 'build_count']) if (p[k] != null && (!Number.isInteger(p[k]) || p[k] < 0 || p[k] > 1000000)) return 'project.' + k + ' must be a non-negative integer.';
  if (!Array.isArray(body.tasks) || body.tasks.length > 100) return 'tasks must be an array containing at most 100 items.';
  const seen = new Set();
  for (const t of body.tasks) {
    if (!t || typeof t !== 'object' || Array.isArray(t) || !str(t.external_key, 180, true) || !str(t.title, 240, true)) return 'Every task needs external_key and title.';
    if (seen.has(t.external_key)) return 'Task external_key values must be unique within a sync request.';
    seen.add(t.external_key);
    if (!str(t.description, 5000) || (t.status != null && !TASK_STATUSES.has(t.status)) || (t.priority != null && !PRIORITIES.has(t.priority))) return 'A task has an invalid status, priority, or field length.';
    if (!validDate(t.start_date) || !validDate(t.due_date)) return 'Task dates must use valid YYYY-MM-DD dates.';
  }
  return null;
}

export function createServiceSyncHandler({ pool, token, ownerId }) {
  return async (req, res) => {
    if (!token || !ownerId) return res.status(503).json({ error: 'ProjectHub service sync is not configured on the server.' });
    const supplied = (req.headers.authorization || '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
    if (!safeTokenEqual(supplied, token)) return res.status(401).json({ error: 'Invalid service token.' });
    const validationError = validateSyncPayload(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    const { source, project, tasks } = req.body;
    const client = await pool.connect();
    try {
      await client.query('begin');
      const p = await client.query(`
        insert into projects (
          owner_id,name,description,category,status,health,priority,progress,
          github_repo_full_name,github_url,github_default_branch,live_url,
          testing_status,production_status,test_passed,test_failed,build_count,
          external_source,external_key
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
        on conflict (owner_id,external_source,external_key)
          where external_source is not null and external_key is not null
        do update set name=excluded.name,description=excluded.description,category=excluded.category,
          status=excluded.status,health=excluded.health,priority=excluded.priority,progress=excluded.progress,
          github_repo_full_name=excluded.github_repo_full_name,github_url=excluded.github_url,
          github_default_branch=excluded.github_default_branch,live_url=excluded.live_url,
          testing_status=excluded.testing_status,production_status=excluded.production_status,
          test_passed=excluded.test_passed,test_failed=excluded.test_failed,build_count=excluded.build_count,
          updated_at=now()
        returning id,(xmax=0) as created
      `, [ownerId,project.name.trim(),project.description||'',project.category||'General',
        project.status||'active',project.health||'on_track',project.priority||'medium',project.progress??0,
        project.github_repo_full_name||null,project.github_url||null,project.github_default_branch||null,
        project.live_url||null,project.testing_status||'unknown',project.production_status||'unknown',
        project.test_passed??0,project.test_failed??0,project.build_count??0,source,project.external_key.trim()]);
      const projectId = p.rows[0].id;
      let taskCreated=0, taskUpdated=0;
      for (let i=0;i<tasks.length;i++) {
        const t=tasks[i];
        const q=await client.query(`
          insert into project_tasks (project_id,title,description,status,priority,start_date,due_date,position,external_source,external_key)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          on conflict (project_id,external_source,external_key)
            where external_source is not null and external_key is not null
          do update set title=excluded.title,description=excluded.description,status=excluded.status,
            priority=excluded.priority,start_date=excluded.start_date,due_date=excluded.due_date,updated_at=now()
          returning (xmax=0) as created
        `,[projectId,t.title.trim(),t.description||'',t.status||'todo',t.priority||'medium',
          t.start_date||null,t.due_date||null,i,source,t.external_key.trim()]);
        if(q.rows[0].created) taskCreated++; else taskUpdated++;
      }
      await client.query('commit');
      res.json({ok:true,source,project:{id:projectId,created:Boolean(p.rows[0].created)},tasks:{received:tasks.length,created:taskCreated,updated:taskUpdated}});
    } catch (error) {
      await client.query('rollback').catch(()=>{});
      throw error;
    } finally {
      client.release();
    }
  };
}
