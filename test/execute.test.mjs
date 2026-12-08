import test from 'node:test';
import assert from 'node:assert/strict';
import { executePlan, stampLine, stampedDone } from '../src/execute.mjs';

const plan = { items: {
  n1: { url: 'https://a.com', category: 'Food', noteIds: ['i1'], hashes: { i1: 'h1' } },
  n2: { url: 'https://b.com', category: 'Food', noteIds: ['i2', 'i3'], hashes: { i2: 'h2', i3: 'h3' } },
  n3: { url: 'https://c.com', category: 'Tech', noteIds: ['i4'], hashes: { i4: 'h4' } },
  n4: { url: 'https://d.com', category: 'Tech', noteIds: ['i5'], hashes: { i5: 'h5' } },
} };
const dec = (o) => Object.fromEntries(Object.entries(o).map(([k, a]) => [k, { action: a }]));

function deps(over = {}) {
  const log = { saves: [], deletes: [], manifest: [], marks: {} };
  const d = {
    log,
    saveAndConfirm: async (url) => { log.saves.push(url); return { status: 'completed', itemId: 'itm_1' }; },
    deleteNote: async (id, hash) => { log.deletes.push([id, hash]); return { status: 'deleted' }; },
    record: (r) => log.manifest.push(r),
    mark: (ref, s) => { log.marks[ref] = s; },
    isDone: (ref) => log.marks[ref] === 'done' || (over.doneRefs ?? []).includes(ref),
    deletedNotes: new Set(),
    now: () => 't',
    ...over,
  };
  return d;
}

test('matter line: save confirmed, then every note deleted, line stamped done, manifest has one row per note', async () => {
  const d = deps();
  const r = await executePlan({ decisions: dec({ n2: 'matter' }), plan, deps: d });
  assert.equal(r.done, 1);
  assert.deepEqual(d.log.saves, ['https://b.com']);
  assert.deepEqual(d.log.deletes.map((x) => x[0]), ['i2', 'i3']);
  assert.equal(d.log.marks.n2, 'done');
  assert.equal(d.log.manifest.length, 2);
  assert.ok(d.log.manifest.every((m) => m.outcome.status === 'deleted' && m.ref === 'n2'));
});
test('a failed or stalled Matter save never reaches the delete, and the line is stamped failed', async () => {
  for (const status of ['failed', 'timeout']) {
    const d = deps({ saveAndConfirm: async () => ({ status, reason: 'x' }) });
    const r = await executePlan({ decisions: dec({ n1: 'matter' }), plan, deps: d });
    assert.equal(d.log.deletes.length, 0);
    assert.equal(r.failed, 1);
    assert.match(d.log.marks.n1, /^failed:/);
    assert.equal(d.log.manifest[0].outcome.status, 'kept');
  }
});
test('delete line: no Matter call, notes deleted', async () => {
  const d = deps();
  await executePlan({ decisions: dec({ n3: 'delete' }), plan, deps: d });
  assert.equal(d.log.saves.length, 0);
  assert.deepEqual(d.log.deletes, [['i4', 'h4']]);
});
test('keep lines do nothing', async () => {
  const d = deps();
  const r = await executePlan({ decisions: dec({ n1: 'keep', n3: 'keep' }), plan, deps: d });
  assert.equal(r.kept, 2);
  assert.equal(d.log.saves.length + d.log.deletes.length, 0);
});
test('a conflict on one note of a duplicate group marks the line failed but still saved to Matter', async () => {
  const d = deps({ deleteNote: async (id) => (id === 'i3' ? { status: 'conflict', reason: 'note changed after the scan; kept' } : { status: 'deleted' }) });
  const r = await executePlan({ decisions: dec({ n2: 'matter' }), plan, deps: d });
  assert.equal(r.failed, 1);
  assert.match(d.log.marks.n2, /conflict/);
  assert.ok(d.deletedNotes.has('i2') && !d.deletedNotes.has('i3'));
});
test('rerun: done lines are skipped, a previously failed line is retried, already-deleted notes are not deleted again', async () => {
  const d = deps({ doneRefs: ['n1'] });
  d.deletedNotes.add('i2');
  const r = await executePlan({ decisions: dec({ n1: 'matter', n2: 'matter' }), plan, deps: d });
  assert.equal(r.skipped, 1);
  assert.equal(r.done, 1);
  assert.deepEqual(d.log.deletes.map((x) => x[0]), ['i3']);
  assert.deepEqual(d.log.saves, ['https://b.com']);
});
test('an auth error from Matter stops the run', async () => {
  let calls = 0;
  const d = deps({ saveAndConfirm: async () => { calls++; return { status: 'failed', reason: 'bad token', code: 'unauthorized' }; } });
  const r = await executePlan({ decisions: dec({ n1: 'matter', n2: 'matter' }), plan, deps: d });
  assert.ok(r.aborted);
  assert.equal(calls, 1);
  assert.equal(d.log.deletes.length, 0);
});
test('limit processes only the first N unfinished lines', async () => {
  const d = deps();
  const r = await executePlan({ decisions: dec({ n1: 'matter', n2: 'matter', n3: 'matter' }), plan, deps: d, limit: 2 });
  assert.equal(r.done, 2);
  assert.equal(d.log.saves.length, 2);
});
test('stampLine sets the status cell of the right row only, replaces earlier stamps, and ignores refs that share a prefix', () => {
  const row = (ref, status = '') => `|  | d | s | sum | u | ${ref} |  | ${status} |`;
  const text = [row('n1'), row('n12')].join('\n');
  let t = stampLine(text, 'n1', 'failed: boom');
  assert.equal(t.split('\n')[0], row('n1', 'failed: boom'));
  assert.equal(t.split('\n')[1], row('n12'));
  t = stampLine(t, 'n1', 'done');
  assert.equal(t.split('\n')[0], row('n1', 'done'));
  assert.deepEqual([...stampedDone(t)], ['n1']);
});
test('matter saves every link; one failure keeps the note and names the link, and a retry completes', async () => {
  const p = { items: { n1: { url: 'https://a.com', urls: ['https://a.com', 'https://z.com'], category: 'F', noteIds: ['i1'], hashes: {} } } };
  const bad = deps({ saveAndConfirm: async (u) => (u === 'https://z.com' ? { status: 'failed', reason: 'x' } : { status: 'completed', itemId: 'itm_a' }) });
  await executePlan({ decisions: dec({ n1: 'matter' }), plan: p, deps: bad });
  assert.equal(bad.log.deletes.length, 0);
  assert.match(bad.log.marks.n1, /^failed:.*https:\/\/z\.com/);
  const good = deps();
  await executePlan({ decisions: dec({ n1: 'matter' }), plan: p, deps: good });
  assert.deepEqual(good.log.saves, ['https://a.com', 'https://z.com']);
  assert.equal(good.log.deletes.length, 1);
  assert.deepEqual(good.log.manifest[0].matterItems.map((m) => m.url), ['https://a.com', 'https://z.com']);
});
