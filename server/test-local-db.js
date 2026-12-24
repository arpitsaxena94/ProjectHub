import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { randomUUID } from 'node:crypto';

const root = await mkdtemp(path.join(tmpdir(), 'projecthub-local-integration-'));
const portProbe = net.createServer();
await new Promise((resolve, reject) => portProbe.once('error', reject).listen(0, '127.0.0.1', resolve));
const port = portProbe.address().port;
await new Promise(resolve => portProbe.close(resolve));
const child = spawn(process.execPath, ['server/index.js'], {
  cwd: process.cwd(),
  env: { ...process.env, LOCAL_MODE: 'true', PORT: String(port), LOCAL_DATA_DIR: root, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let output = '';
child.stdout.on('data', chunk => { output += chunk.toString(); });
child.stderr.on('data', chunk => { output += chunk.toString(); });

async function request(pathname, options = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${pathname} returned ${response.status}: ${body.error || 'request failed'}`);
  return body;
}
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error('Local server exited during startup. ' + output);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Local server did not become ready. ' + output);
}
try {
  await waitForServer();
  const email = 'local-test@example.invalid';
  const password = 'LocalTestPassword!2026';
  const signedUp = await request('/api/local-auth/signup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name: 'Local Test' })
  });
  if (!signedUp.token || !signedUp.user?.id) throw new Error('Local signup did not return a session.');
  const signedIn = await request('/api/local-auth/signin', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const token = signedIn.token;
  const projectId = randomUUID(), taskId = randomUUID(), milestoneId = randomUUID();
  const mutations = [
    { mutationId: randomUUID(), method: 'POST', path: '/projects', body: { id: projectId, name: 'Local integration project', category: 'Test', status: 'active', priority: 'high', progress: 0 } },
    { mutationId: randomUUID(), method: 'POST', path: '/tasks', body: { id: taskId, project_id: projectId, title: 'Local integration task', priority: 'medium', start_date: '2026-01-05', due_date: '2026-01-07' } },
    { mutationId: randomUUID(), method: 'POST', path: '/milestones', body: { id: milestoneId, project_id: projectId, title: 'Local integration milestone' } }
  ];
  const sync = await request('/api/offline/sync', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ mutations })
  });
  if (sync.applied !== 3 || sync.failed !== 0) throw new Error('Local CRUD sync failed: ' + JSON.stringify(sync.results));
  const headers = { Authorization: 'Bearer ' + token };
  const [projects, tasks, milestones] = await Promise.all([
    request('/api/projects', { headers }),
    request('/api/tasks', { headers }),
    request('/api/milestones', { headers })
  ]);
  if (!projects.items?.some(x => x.id === projectId) || !tasks.items?.some(x => x.id === taskId) || !milestones.items?.some(x => x.id === milestoneId)) {
    throw new Error('Local CRUD verification did not find all saved records.');
  }
  const savedTask = tasks.items.find(x => x.id === taskId);
  if (String(savedTask.start_date).slice(0,10) !== '2026-01-05') throw new Error('Task start date was not preserved by offline sync.');
  const nextTask = await request('/api/tasks', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: projectId, title: 'Dependent integration task', start_date: '2026-01-08', due_date: '2026-01-10' })
  });
  const dependency = await request('/api/task-dependencies', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ predecessor_task_id: taskId, successor_task_id: nextTask.item.id })
  });
  const dependencies = await request('/api/task-dependencies', { headers });
  if (!dependencies.items?.some(x => x.id === dependency.item.id)) throw new Error('Task dependency was not saved.');
  const circular = await fetch(`http://127.0.0.1:${port}/api/task-dependencies`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ predecessor_task_id: nextTask.item.id, successor_task_id: taskId })
  });
  if (circular.status !== 409) throw new Error('Circular dependency was not rejected (HTTP ' + circular.status + ').');
  console.log('ProjectHub local integration test passed: server boot, local auth, Projects, Tasks, Milestones, task dates, dependency CRUD and circular dependency protection.');
} finally {
  child.kill('SIGTERM');
  await new Promise(resolve => {
    if (child.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 2500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
  await rm(root, { recursive: true, force: true });
}
