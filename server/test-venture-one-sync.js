import test from 'node:test';
import assert from 'node:assert/strict';
import { createVentureOneSyncHandler } from './venture-one-sync.js';

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('fails closed when Venture One credentials are missing', async () => {
  const res = responseRecorder();
  const handler = createVentureOneSyncHandler({ pool: {}, url: '', token: '' });
  await handler({ userId: 'user-1' }, res);
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /not configured/i);
});

test('sends only the signed-in user portfolio using the machine key', async () => {
  const rows = [{
    id: 'project-1', name: 'Dream Machine', status: 'active', progress: 25,
    github_url: 'https://github.com/arpitsaxena94/dream_machine',
    tasks: [{ id: 'task-1', title: 'Production deployment', status: 'done' }]
  }];
  const pool = { query: async (_sql, params) => {
    assert.deepEqual(params, ['user-1']);
    return { rows };
  }};
  let request;
  const fetchImpl = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ accepted: 1, source: 'ProjectHub' }) };
  };
  const res = responseRecorder();
  const handler = createVentureOneSyncHandler({
    pool, url: 'https://venture-one-staging-sync.onrender.com/api/integrations/projecthub/sync',
    token: 'x'.repeat(40), fetchImpl
  });
  await handler({ userId: 'user-1' }, res);

  assert.equal(request.url, 'https://venture-one-staging-sync.onrender.com/api/integrations/projecthub/sync');
  assert.equal(request.options.headers['X-ProjectHub-Sync-Key'], 'x'.repeat(40));
  assert.equal(JSON.parse(request.options.body).projects[0].id, 'project-1');
  assert.equal(res.body.ok, true);
  assert.equal(res.body.accepted, 1);
});

test('does not call Venture One when the user has no projects', async () => {
  const pool = { query: async () => ({ rows: [] }) };
  const fetchImpl = async () => { throw new Error('must not call upstream'); };
  const res = responseRecorder();
  const handler = createVentureOneSyncHandler({ pool, url: 'https://example.test/sync', token: 'x'.repeat(40), fetchImpl });
  await handler({ userId: 'user-1' }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.accepted, 0);
});

test('returns a safe gateway error when Venture One rejects the request', async () => {
  const pool = { query: async () => ({ rows: [{ id: 'p1', name: 'Project', status: 'planning', progress: 0, tasks: [] }] }) };
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({ error: 'Invalid integration credentials' }) });
  const res = responseRecorder();
  const handler = createVentureOneSyncHandler({ pool, url: 'https://example.test/sync', token: 'x'.repeat(40), fetchImpl });
  await handler({ userId: 'user-1' }, res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.upstreamStatus, 401);
});
