import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshReview } from '../src/refresh.mjs';

const plan = { items: {
  n1: { url: 'https://a.com/x?ampstate=1', noteIds: ['i1'], hashes: { i1: 'h1' } },
  n2: { url: 'https://b.com', noteIds: ['i2'], hashes: { i2: 'h2' } },
  n3: { url: 'https://c.com', noteIds: ['i3'], hashes: { i3: 'h3' } },
  n4: { url: 'https://d.com', noteIds: ['i4'], hashes: { i4: 'h4' } },
} };
const text = `## A (4)
default: delete
|matter  | d | s | sum | https://a.com/x?ampstate=1 | n1 |  |  |
|  | d | s | sum | https://b.com | n2 | dup |  |
| delete | d | s | sum | https://c.com | n3 |  | done |
| keep | d | s | sum | https://d.com | n4 |  |  |`;
const reads = new Map([
  ['i1', { hash: 'h1', urls: ['https://a.com/x?state=1', 'https://e.com'] }],
  ['i2', { hash: 'CHANGED', urls: ['https://b.com'] }],
]);
const cached = new Map([['i3', ['https://c.com', 'https://f.com']], ['i4', ['https://d.com']]]);

test('refresh updates only url and flags cells and reports pending, finished, edited and unreadable rows', () => {
  const r = refreshReview({ text, plan, reads, cached, doneRefs: new Set(['n3']) });
  const lines = r.text.split('\n');
  assert.equal(lines[1], 'default: delete');
  assert.equal(lines[2], '|matter  | d | s | sum | https://a.com/x?state=1<br>https://e.com | n1 | links:2 |  |');
  assert.equal(lines[3], text.split('\n')[3]);
  assert.match(lines[4], /^\| delete \|.*links:2 \| done \|$/);
  assert.deepEqual(r.report.pending.map((x) => [x.ref, x.action]), [['n1', 'matter']]);
  assert.deepEqual(r.report.finished[0].added, ['https://f.com']);
  assert.deepEqual(r.report.edited, ['n2']);
  assert.deepEqual(r.report.unreadable, ['n4']);
  assert.deepEqual(r.plan.items.n2.hashes, { i2: 'h2' });
  assert.equal(plan.items.n1.urls, undefined);
});
