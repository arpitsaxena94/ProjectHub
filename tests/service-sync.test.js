import test from 'node:test';
import assert from 'node:assert/strict';
import { safeTokenEqual, validateSyncPayload } from '../server/service-sync.js';

const payload = () => ({
  source: 'chausar',
  project: { external_key: 'arpitsaxena94/Chausar', name: 'Chausar', status: 'active', health: 'at_risk', priority: 'high', progress: 50 },
  tasks: [{ external_key: 'HM-42', title: 'Rules engine', status: 'in_progress', priority: 'high', start_date: '2026-12-26', due_date: '2026-12-29' }]
});

test('accepts a well-formed project and task sync payload', () => {
  assert.equal(validateSyncPayload(payload()), null);
});

test('rejects missing external project identity and malformed dates', () => {
  const p = payload(); delete p.project.external_key;
  assert.match(validateSyncPayload(p), /external_key/);
  const q = payload(); q.tasks[0].due_date = '2026-02-30';
  assert.match(validateSyncPayload(q), /valid YYYY-MM-DD/);
});

test('rejects duplicate task keys and unsupported statuses', () => {
  const p = payload(); p.tasks.push({ ...p.tasks[0] });
  assert.match(validateSyncPayload(p), /unique/);
  const q = payload(); q.tasks[0].status = 'finished-ish';
  assert.match(validateSyncPayload(q), /invalid status/);
});

test('compares service tokens without exposing length-dependent comparison', () => {
  assert.equal(safeTokenEqual('secret-one', 'secret-one'), true);
  assert.equal(safeTokenEqual('secret-one', 'secret-two'), false);
  assert.equal(safeTokenEqual('', 'secret-one'), false);
});
