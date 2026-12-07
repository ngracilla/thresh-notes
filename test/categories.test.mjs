import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, FALLBACK } from '../src/categories.mjs';

const names = ['A', 'B', 'C', 'D', 'E'];
const enrich = [{ url: 'u1', usable: true }, { url: 'u2', usable: true }, { url: 'u3', usable: false, reason: 'no text' }];

test('valid assignment: usable groups get their category, unusable get the fallback', () => {
  const r = classify(enrich, { categories: names, assignments: { u1: 'A', u2: 'B' } });
  assert.equal(r.ok, true);
  assert.equal(r.byUrl.get('u3'), FALLBACK);
  assert.equal(r.byUrl.size, 3);
});
test('a usable group without a category is a problem', () => {
  assert.equal(classify(enrich, { categories: names, assignments: { u1: 'A' } }).ok, false);
});
test('unknown category, stray assignment and category-count limits are problems', () => {
  assert.equal(classify(enrich, { categories: names, assignments: { u1: 'Z', u2: 'B' } }).ok, false);
  assert.equal(classify(enrich, { categories: names, assignments: { u1: 'A', u2: 'B', ghost: 'A' } }).ok, false);
  assert.equal(classify(enrich, { categories: ['A', 'B'], assignments: { u1: 'A', u2: 'B' } }).ok, false);
  assert.equal(classify(enrich, { categories: [...names, 'F', 'G', 'H', 'I'], assignments: { u1: 'A', u2: 'B' } }).ok, false);
});
test('the fallback may not be a topic category', () => {
  assert.equal(classify(enrich, { categories: [...names.slice(0, 4), FALLBACK], assignments: { u1: 'A', u2: 'B' } }).ok, false);
});
