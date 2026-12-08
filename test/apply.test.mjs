import test from 'node:test';
import assert from 'node:assert/strict';
import { runApply, summarize, approvalCode } from '../src/apply.mjs';
import { parseReview } from '../src/review.mjs';

const plan = { items: {
  n1: { url: 'https://a.com', category: 'Food', noteIds: ['i1'], ownWords: false },
  n2: { url: 'https://b.com', category: 'Food', noteIds: ['i2', 'i3'], ownWords: false, duplicate: true },
  n3: { url: 'https://c.com', category: 'Tech', noteIds: ['i4'], ownWords: true },
} };
const review = (extra = '') => `
## Food (2)
default: matter
|  | 2026-01-01 | s | sum | https://a.com | n1 |  |  |
|  | 2026-01-01 | s | sum | https://b.com | n2 | dup |  |
## Tech (1)
default: delete
|  | 2026-01-01 | s | sum | https://c.com | n3 | +words |  |
${extra}`;

function spies() {
  const calls = [];
  return { calls, execute: async (decisions) => { calls.push(decisions); return 'done'; } };
}

test('without an approval code nothing is executed (dry run)', async () => {
  const s = spies();
  const r = await runApply({ reviewText: review(), plan, approve: null, execute: s.execute });
  assert.equal(r.executed, false);
  assert.equal(s.calls.length, 0);
  assert.ok(r.code);
});
test('a wrong approval code executes nothing', async () => {
  const s = spies();
  const r = await runApply({ reviewText: review(), plan, approve: 'deadbeef', execute: s.execute });
  assert.equal(r.executed, false);
  assert.match(r.reason, /does not match/);
  assert.equal(s.calls.length, 0);
});
test('the matching code executes once with the resolved decisions', async () => {
  const s = spies();
  const dry = await runApply({ reviewText: review(), plan, approve: null, execute: s.execute });
  const r = await runApply({ reviewText: review(), plan, approve: dry.code, execute: s.execute });
  assert.equal(r.executed, true);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].n1.action, 'matter');
  assert.equal(s.calls[0].n3.action, 'keep');
});
test('editing the file after the summary invalidates the earlier code', async () => {
  const s = spies();
  const dry = await runApply({ reviewText: review(), plan, approve: null, execute: s.execute });
  const edited = review().replace('|  | 2026-01-01 | s | sum | https://a.com | n1 |', '| delete | 2026-01-01 | s | sum | https://a.com | n1 |');
  assert.notEqual(edited, review());
  const r = await runApply({ reviewText: edited, plan, approve: dry.code, execute: s.execute });
  assert.equal(r.executed, false);
  assert.equal(s.calls.length, 0);
});
test('a file where everything is keep has nothing to apply even with the right code', async () => {
  const s = spies();
  const text = '## Food (1)\ndefault: keep\n\n|  | d | s | sum | https://a.com | n1 |  |  |';
  const dry = await runApply({ reviewText: text, plan, approve: null, execute: s.execute });
  const r = await runApply({ reviewText: text, plan, approve: dry.code, execute: s.execute });
  assert.equal(r.executed, false);
  assert.equal(r.reason, 'nothing to apply');
  assert.equal(s.calls.length, 0);
});
test('summary counts groups and notes, own-words keeps, duplicates and the save time', () => {
  const { decisions, problems } = parseReview(review(), plan);
  const s = summarize(plan, decisions, problems);
  assert.deepEqual(s.byAction.matter, { groups: 2, notes: 3 });
  assert.deepEqual(s.byAction.keep, { groups: 1, notes: 1 });
  assert.equal(s.notesDeleted, 3);
  assert.equal(s.ownWordsKept, 1);
  assert.equal(s.duplicateGroups, 1);
  assert.equal(s.estimatedSaveMinutes, 1);
  assert.equal(approvalCode(plan, decisions), approvalCode(plan, decisions));
});

test('rows finished in earlier runs are reported as already done, not as work still to do', () => {
  const { decisions } = parseReview(review().replace('|  | 2026-01-01 | s | sum | https://a.com | n1 |', '| matter | 2026-01-01 | s | sum | https://a.com | n1 |'), plan);
  const s = summarize(plan, decisions, [], new Set(['n1']));
  assert.equal(s.alreadyDone, 1);
  assert.equal(s.byAction.matter.groups, 1); // n2 still to do; n1 is done
});

test('every link counts: the code changes with the link list, and multi-link rows with actions are counted', () => {
  const p = { items: { n1: { url: 'https://a.com', category: 'F', noteIds: ['i1'] } } };
  const more = { items: { n1: { ...p.items.n1, urls: ['https://a.com', 'https://z.com'] } } };
  const d = { n1: { action: 'matter', why: 'line' } };
  assert.notEqual(approvalCode(p, d), approvalCode(more, d));
  const s = summarize(more, d);
  assert.equal(s.matterSaves, 2);
  assert.equal(s.multiLinkActioned, 1);
});
