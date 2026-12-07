// Categories: validate an assignment of groups to categories and build the classified plan input.
// Usage: node src/categories.mjs [--out DIR]   (reads .thresh/enrich.json and .thresh/categories.json)
import { readFileSync, writeFileSync } from 'node:fs';

export const FALLBACK = "Couldn't get additional information";
export const MIN_CATEGORIES = 5;
export const MAX_CATEGORIES = 8;

// enrich: [{url, usable, reason, ...}], spec: {categories: [names], assignments: {url: name}}
// Returns {ok, problems, byUrl} where every usable group has exactly one topic category and unusable ones get the fallback.
export function classify(enrich, spec) {
  const problems = [];
  const names = new Set(spec.categories);
  if (names.has(FALLBACK)) problems.push('the fallback category must not be listed as a topic category');
  if (names.size < MIN_CATEGORIES || names.size > MAX_CATEGORIES) problems.push(`need ${MIN_CATEGORIES} to ${MAX_CATEGORIES} topic categories, have ${names.size}`);
  const byUrl = new Map();
  const urls = new Set(enrich.map((r) => r.url));
  for (const r of enrich) {
    if (!r.usable) { byUrl.set(r.url, FALLBACK); continue; }
    const c = spec.assignments[r.url];
    if (!c) problems.push('a usable group has no category');
    else if (!names.has(c)) problems.push(`unknown category "${c}"`);
    else byUrl.set(r.url, c);
  }
  for (const u of Object.keys(spec.assignments)) if (!urls.has(u)) problems.push('an assignment refers to a group that does not exist');
  return { ok: problems.length === 0, problems, byUrl };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '.thresh';
  const enrich = JSON.parse(readFileSync(`${OUT}/enrich.json`, 'utf8'));
  const spec = JSON.parse(readFileSync(`${OUT}/categories.json`, 'utf8'));
  const r = classify(enrich, spec);
  if (!r.ok) { console.error('INVALID:', r.problems.join('; ')); process.exit(1); }
  writeFileSync(`${OUT}/classified.json`, JSON.stringify(enrich.map((e) => ({ ...e, category: r.byUrl.get(e.url) })), null, 1));
  const counts = {};
  for (const c of r.byUrl.values()) counts[c] = (counts[c] ?? 0) + 1;
  console.log(JSON.stringify({ groups: enrich.length, assignedExactlyOnce: r.byUrl.size, categories: counts }, null, 1));
}
