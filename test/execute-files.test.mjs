import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executePlan, fileDeps } from '../src/execute.mjs';
import { parseReview } from '../src/review.mjs';

const plan = { items: {
  n1: { url: 'https://a.com', category: 'Food', noteIds: ['i1'], hashes: { i1: 'h1' } },
  n2: { url: 'https://b.com', category: 'Food', noteIds: ['i2'], hashes: { i2: 'h2' } },
} };
const review = '## Food (2)\ndefault: matter\n\n| action | date | source | summary | url | ref | flags | status |\n|---|---|---|---|---|---|---|---|\n|  | 2026-01-01 | s | a | https://a.com | n1 |  |  |\n|  | 2026-01-01 | s | b | https://b.com | n2 |  |  |\n';

test('state, stamps and manifest persist: a second run skips finished lines and retries failed ones', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'thresh-'));
  const reviewPath = join(dir, 'review.md');
  writeFileSync(reviewPath, review);
  const saves = [];
  // run 1: the first save works, the second fails
  const mk = (failUrl) => fileDeps({
    dir, reviewPath,
    saveAndConfirm: async (url) => { saves.push(url); return url === failUrl ? { status: 'timeout', reason: 'slow' } : { status: 'completed', itemId: 'itm_1' }; },
    deleteNote: async () => ({ status: 'deleted' }),
  });
  const decisions = parseReview(review, plan).decisions;
  const r1 = await executePlan({ decisions, plan, deps: mk('https://b.com') });
  assert.deepEqual([r1.done, r1.failed], [1, 1]);
  const text1 = readFileSync(reviewPath, 'utf8');
  assert.match(text1, /\| n1 \|\s*\|\s*done \|/);
  assert.match(text1, /\| n2 \|\s*\|\s*failed: Matter save timeout/);
  // the stamps do not change what the file means
  assert.deepEqual(parseReview(text1, plan).decisions.n1.action, 'matter');

  // run 2 (fresh process): n1 skipped, n2 retried and now works
  saves.length = 0;
  const r2 = await executePlan({ decisions: parseReview(text1, plan).decisions, plan, deps: mk(null) });
  assert.deepEqual([r2.skipped, r2.done], [1, 1]);
  assert.deepEqual(saves, ['https://b.com']);
  assert.match(readFileSync(reviewPath, 'utf8'), /\| n2 \|\s*\|\s*done \|/);

  // the manifest lists every note outcome with its note ID, usable as the undo map
  const manifest = readFileSync(join(dir, 'manifest.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const deleted = manifest.filter((m) => m.outcome.status === 'deleted').map((m) => m.noteId).sort();
  assert.deepEqual(deleted, ['i1', 'i2']);
  assert.ok(manifest.some((m) => m.outcome.status === 'kept' && m.noteId === 'i2'));
});
