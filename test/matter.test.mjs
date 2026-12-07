import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadToken, createClient, redact, MatterError, SAVE_INTERVAL_MS } from '../src/matter.mjs';

const res = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });
// fake fetch driven by a queue of responses; records calls
const fake = (queue) => { const calls = []; const f = async (url, opts) => { calls.push({ url, method: opts.method }); const r = queue.shift(); if (!r) throw new Error('no response queued'); return r; }; f.calls = calls; return f; };
const clock = () => { let t = 0; return { now: () => t, sleep: async (ms) => { t += ms; clock.slept.push(ms); } }; };

test('loadToken reads the environment, then .env, and never includes the value in errors', () => {
  assert.equal(loadToken({ env: { MATTER_API_TOKEN: 'mat_abc' }, envPath: '/nonexistent' }), 'mat_abc');
  const dir = mkdtempSync(join(tmpdir(), 'thresh-'));
  writeFileSync(join(dir, '.env'), 'OTHER=1\nMATTER_API_TOKEN=mat_fromfile\n');
  assert.equal(loadToken({ env: {}, envPath: join(dir, '.env') }), 'mat_fromfile');
  assert.throws(() => loadToken({ env: {}, envPath: '/nonexistent' }), /No Matter API token/);
  try { loadToken({ env: { MATTER_API_TOKEN: 'secretvalue' }, envPath: '/nonexistent' }); assert.fail('should throw'); }
  catch (e) { assert.ok(e instanceof MatterError); assert.ok(!e.message.includes('secretvalue')); }
});
test('redact hides anything that looks like a token', () => {
  assert.equal(redact('bad token mat_a1B2c3 here'), 'bad token mat_*** here');
});
test('saveAndConfirm returns completed for a cached save', async () => {
  const c = clock(); clock.slept = [];
  const f = fake([res(201, { id: 'itm_1', title: 'T', processing_status: 'completed', content_type: 'article' })]);
  const m = createClient({ token: 'mat_x', fetchImpl: f, sleep: c.sleep, now: c.now });
  const r = await m.saveAndConfirm('https://a.com');
  assert.deepEqual([r.status, r.itemId, r.title], ['completed', 'itm_1', 'T']);
});
test('saveAndConfirm polls a processing save until completed', async () => {
  const c = clock(); clock.slept = [];
  const f = fake([res(201, { id: 'sav_1', processing_status: 'processing' }), res(200, { id: 'sav_1', processing_status: 'processing' }), res(200, { id: 'itm_9', title: 'Done', processing_status: 'completed' })]);
  const m = createClient({ token: 'mat_x', fetchImpl: f, sleep: c.sleep, now: c.now });
  const r = await m.saveAndConfirm('https://a.com', { pollMs: 5000 });
  assert.equal(r.status, 'completed');
  assert.equal(r.itemId, 'itm_9');
  assert.deepEqual(f.calls.map((x) => x.method), ['POST', 'GET', 'GET']);
});
test('a save that never leaves processing times out and is reported, not confirmed', async () => {
  const c = clock(); clock.slept = [];
  const stuck = () => res(200, { id: 'sav_2', processing_status: 'processing' });
  const f = fake([res(201, { id: 'sav_2', processing_status: 'processing' }), ...Array.from({ length: 50 }, stuck)]);
  const m = createClient({ token: 'mat_x', fetchImpl: f, sleep: c.sleep, now: c.now });
  const r = await m.saveAndConfirm('https://a.com', { pollMs: 5000, maxWaitMs: 20000 });
  assert.equal(r.status, 'timeout');
});
test('a failed extraction and an API error are reported as failed without throwing', async () => {
  const c = clock(); clock.slept = [];
  let m = createClient({ token: 'mat_x', fetchImpl: fake([res(201, { id: 'itm_3', processing_status: 'failed' })]), sleep: c.sleep, now: c.now });
  assert.equal((await m.saveAndConfirm('https://a.com')).status, 'failed');
  m = createClient({ token: 'mat_x', fetchImpl: fake([res(422, { error: { code: 'unprocessable', message: 'URL must start with http://' } })]), sleep: c.sleep, now: c.now });
  const r = await m.saveAndConfirm('ftp://a');
  assert.equal(r.status, 'failed');
  assert.equal(r.code, 'unprocessable');
});
test('saves are paced to the save rate limit', async () => {
  const c = clock(); clock.slept = [];
  const ok = (id) => res(201, { id, processing_status: 'completed' });
  const m = createClient({ token: 'mat_x', fetchImpl: fake([ok('itm_1'), ok('itm_2')]), sleep: c.sleep, now: c.now });
  await m.saveAndConfirm('https://a.com');
  const before = c.now();
  await m.saveAndConfirm('https://b.com');
  assert.ok(c.now() - before >= SAVE_INTERVAL_MS - 1);
});
test('a 429 waits the Retry-After time and retries', async () => {
  const c = clock(); clock.slept = [];
  const f = fake([res(429, { error: { code: 'rate_limited', message: 'slow down' } }, { 'retry-after': '12' }), res(201, { id: 'itm_5', processing_status: 'completed' })]);
  const m = createClient({ token: 'mat_x', fetchImpl: f, sleep: c.sleep, now: c.now });
  const r = await m.saveAndConfirm('https://a.com');
  assert.equal(r.status, 'completed');
  assert.ok(clock.slept.includes(12000));
  assert.equal(f.calls.length, 2);
});
test('an error message from the API never carries the token', async () => {
  const c = clock(); clock.slept = [];
  const m = createClient({ token: 'mat_x', fetchImpl: fake([res(401, { error: { code: 'unauthorized', message: 'Invalid token mat_leak123' } })]), sleep: c.sleep, now: c.now });
  await assert.rejects(m.me(), (e) => !e.message.includes('leak123') && e.status === 401);
});
