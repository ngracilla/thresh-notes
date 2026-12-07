import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteGuarded } from '../src/notes-delete.mjs';

const H1 = 'sha256:' + '1'.repeat(64);
const H2 = 'sha256:' + '2'.repeat(64);
// fake mcp: handlers by tool name; records calls
const fake = (handlers) => { const calls = []; return { calls, call: async (name, args) => { calls.push({ name, args }); return handlers[name](args); } }; };
const ok = (data) => ({ ok: true, timedOut: false, data, text: '' });

test('unchanged note: deleted using the freshly read hash', async () => {
  const m = fake({ 'get-note-content': () => ok({ contentHash: H1 }), 'delete-note': () => ok({ id: 'x' }) });
  const r = await deleteGuarded(m, 'id1', H1);
  assert.equal(r.status, 'deleted');
  assert.deepEqual(m.calls.map((c) => c.name), ['get-note-content', 'delete-note']);
  assert.equal(m.calls[1].args.expectedContentHash, H1);
});
test('note changed after the scan: kept, and delete is never called', async () => {
  const m = fake({ 'get-note-content': () => ok({ contentHash: H2 }), 'delete-note': () => assert.fail('must not delete') });
  const r = await deleteGuarded(m, 'id1', H1);
  assert.equal(r.status, 'conflict');
  assert.equal(m.calls.length, 1);
});
test('server reports a revision conflict during the delete: kept', async () => {
  const m = fake({ 'get-note-content': () => ok({ contentHash: H1 }), 'delete-note': () => ({ ok: false, timedOut: false, data: { error: { code: 'revision_conflict' } }, text: 'revision_conflict' }) });
  assert.equal((await deleteGuarded(m, 'id1', H1)).status, 'conflict');
});
test('unreadable note: failed, no delete', async () => {
  const m = fake({ 'get-note-content': () => ({ ok: false, timedOut: false, data: null, text: 'boom' }), 'delete-note': () => assert.fail('must not delete') });
  assert.equal((await deleteGuarded(m, 'id1', H1)).status, 'failed');
});
test('missing note: gone', async () => {
  const m = fake({ 'get-note-content': () => ({ ok: false, timedOut: false, data: null, text: 'Note not found' }), 'delete-note': () => assert.fail('x') });
  assert.equal((await deleteGuarded(m, 'id1', H1)).status, 'gone');
});
test('a delete that times out is uncertain, not failed', async () => {
  const m = fake({ 'get-note-content': () => ok({ contentHash: H1 }), 'delete-note': () => ({ ok: false, timedOut: true, data: null, text: '' }) });
  assert.equal((await deleteGuarded(m, 'id1', H1)).status, 'uncertain');
});
