import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReview, buildReview, hasOwnWords } from '../src/review.mjs';
import { FALLBACK } from '../src/categories.mjs';

const plan = { items: { n1: { ownWords: false }, n2: { ownWords: false }, n3: { ownWords: true }, n4: { ownWords: false } } };
const file = (body) => body.trim();

test('a line with no action inherits the section default', () => {
  const r = parseReview(file(`
## A (2)
default: matter
|  | 2026-01-01 | s | sum | https://a.com | n1 |  |  |
|  | 2026-01-01 | s | sum | https://b.com | n2 |  |  |
`), plan);
  assert.equal(r.decisions.n1.action, 'matter');
  assert.equal(r.decisions.n2.action, 'matter');
});
test('a line action overrides the section default', () => {
  const r = parseReview(file(`
## A (2)
default: matter
| delete | 2026-01-01 | s | sum | https://a.com | n1 |  |  |
| Keep | 2026-01-01 | s | sum | https://b.com | n2 |  |  |
`), plan);
  assert.equal(r.decisions.n1.action, 'delete');
  assert.equal(r.decisions.n2.action, 'keep');
});
test('moving a line to another section changes its inherited default', () => {
  const r = parseReview(file(`
## A (1)
default: matter
|  | d | s | sum | https://b.com | n2 |  |  |
## B (1)
default: delete
|  | d | s | sum | https://a.com | n1 |  |  |
`), plan);
  assert.equal(r.decisions.n2.action, 'matter');
  assert.equal(r.decisions.n1.action, 'delete');
});
test('unknown action words and unknown defaults mean keep and are reported', () => {
  const r = parseReview(file(`
## A (1)
default: mater
| mattr | d | s | sum | https://a.com | n1 |  |  |
|  | d | s | sum | https://b.com | n2 |  |  |
`), plan);
  assert.equal(r.decisions.n1.action, 'keep');
  assert.equal(r.decisions.n2.action, 'keep');
  assert.equal(r.problems.length, 2);
});
test('missing lines and unreadable lines mean keep; the file is not required to list everything', () => {
  const r = parseReview(file(`
## A (1)
default: delete
this row was damaged | n2
`), plan);
  assert.equal(r.decisions.n1.action, 'keep');
  assert.equal(r.decisions.n1.why, 'line missing');
  assert.equal(r.decisions.n2.action, 'keep');
});
test('a note with the owner\'s own words never inherits matter or delete, but obeys an explicit action', () => {
  const r = parseReview(file(`
## A (2)
default: delete
|  | d | s | sum | https://a.com | n3 | +words |  |
| matter | d | s | sum | https://b.com | n3 | +words |  |
`), plan);
  // the second line for n3 is explicit and wins (last line for a note decides)
  assert.equal(r.decisions.n3.action, 'matter');
  const r2 = parseReview(file(`
## A (1)
default: delete
|  | d | s | sum | https://a.com | n3 | +words |  |
`), plan);
  assert.equal(r2.decisions.n3.action, 'keep');
  assert.match(r2.decisions.n3.why, /own words/);
});
test('a line for a note that is not in the plan is ignored', () => {
  const r = parseReview(file(`
## A (1)
default: matter
|  | d | s | sum | https://a.com | n99 |  |  |
`), plan);
  assert.equal(r.decisions.n99, undefined);
});
test('hasOwnWords compares body length with the title line', () => {
  assert.equal(hasOwnWords({ title: 'Short title', ownLen: 20 }), false);
  assert.equal(hasOwnWords({ title: 'Short title', ownLen: 90 }), true);
});
test('buildReview writes section defaults, per-line date, flags, and keeps the fallback last with default keep', () => {
  const groups = [
    { url: 'https://a.com/1', host: 'a.com', x: false, notes: [{ id: 'i1', title: 'A page', ownLen: 6, modified: '2023-05-01T00:00:00Z', contentHash: 'h1', folder: 'F' }] },
    { url: 'https://b.com/2', host: 'b.com', x: false, notes: [{ id: 'i2', title: 'https://b.com/2', ownLen: 0, modified: '2021-02-03T00:00:00Z', contentHash: 'h2', folder: 'F' }, { id: 'i3', title: 'x', ownLen: 0, modified: '2020-01-01T00:00:00Z', contentHash: 'h3', folder: 'F' }] },
  ];
  const classified = [
    { url: 'https://a.com/1', category: 'Food', usable: true, text: 'A page' },
    { url: 'https://b.com/2', category: FALLBACK, usable: false, reason: 'title is a URL or empty' },
  ];
  const { text, plan: p } = buildReview(classified, groups, new Date('2026-12-07T00:00:00Z'));
  assert.ok(text.indexOf('## Food') < text.indexOf(`## ${FALLBACK}`));
  assert.ok(!/default: matter|default: delete/.test(text), 'no section may default to an action that changes anything');
  assert.equal((text.match(/\ndefault: keep/g) ?? []).length, 2);
  assert.match(text, /2023-05-01/);
  assert.match(text, /\| n2 \| dup \|/);
  assert.deepEqual(Object.keys(p.items), ['n1', 'n2']);
  assert.deepEqual(p.items.n2.noteIds, ['i2', 'i3']);
  assert.equal(p.items.n2.hashes.i3, 'h3');
});
test('buildReview shows every link of a row and flags the count, including across a duplicate group', () => {
  const note = (id, urls) => ({ id, title: 't', ownLen: 0, urls });
  const groups = [
    { url: 'https://a.com/1', host: 'a.com', notes: [note('i1', ['https://a.com/1'])] },
    { url: 'https://b.com/1', host: 'b.com', notes: [note('i2', ['https://b.com/1', 'https://c.com']), note('i3', ['https://d.com', 'https://b.com/1'])] },
  ];
  const { text, plan: p } = buildReview(groups.map((g) => ({ url: g.url, category: 'A', usable: true, text: 't' })), groups);
  assert.deepEqual(p.items.n1.urls, ['https://a.com/1']);
  assert.deepEqual(p.items.n2.urls, ['https://b.com/1', 'https://c.com', 'https://d.com']);
  assert.match(text, /https:\/\/b\.com\/1<br>https:\/\/c\.com<br>https:\/\/d\.com \| n2 \| dup links:3 \|/);
});
