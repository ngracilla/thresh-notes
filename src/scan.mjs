// Scan the live library for link-primary notes. Resumable: results are cached by note ID in .thresh/scan.jsonl.
// Usage: node src/scan.mjs [--limit N] [--out DIR]
import { mkdirSync, existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { connect } from './mcp.mjs';
import { classifyNote, groupByUrl, buildExclusions } from './links.mjs';

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
const OUT = arg('--out', '.thresh');
const LIMIT = Number(arg('--limit', 0));
mkdirSync(OUT, { recursive: true });
const readJsonl = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

const mcp = await connect();
try {
  const stats = await mcp.call('get-notes-stats');
  if (!stats.ok) throw new Error('get-notes-stats failed; is Notes automation allowed?');
  const folders = stats.data.accounts[0].folders.filter((f) => f.name !== 'Recently Deleted');
  const expected = folders.reduce((n, f) => n + f.noteCount, 0);

  // 1. Enumerate per folder. A folder that stalls is recovered through library-wide searches (title "(@", body "x.com").
  const notes = new Map();
  const stalled = [];
  for (const f of folders) {
    const r = await mcp.call('list-notes', { folder: f.name }, 20000);
    if (!r.ok) { stalled.push(f.name); continue; }
    for (const n of r.data.notes) notes.set(n.id, { id: n.id, title: n.title, folder: f.name });
  }
  let recovered = 0;
  if (stalled.length) {
    for (const q of [{ query: '(@' }, { query: 'x.com', searchContent: true }]) {
      const r = await mcp.call('search-notes', { ...q, limit: 1000 }, 90000);
      for (const n of r.data?.notes ?? []) if (stalled.includes(n.folder) && !notes.has(n.id)) { notes.set(n.id, { id: n.id, title: n.title, folder: n.folder }); recovered++; }
    }
  }

  // 2. Read each note once (cached), keeping features and URLs, never bodies.
  const scanPath = `${OUT}/scan.jsonl`;
  const cached = new Map(readJsonl(scanPath).map((r) => [r.id, r]));
  let todo = [...notes.values()].filter((n) => !cached.has(n.id));
  if (LIMIT) todo = todo.slice(0, LIMIT);
  let done = 0;
  for (const n of todo) {
    const c = await mcp.call('get-note-content', { id: n.id });
    const row = c.ok
      ? { ...n, ...classifyNote({ title: n.title, contentData: c.data }), contentHash: c.data.contentHash }
      : { ...n, kind: 'unreadable', urls: [], hosts: [], ownLen: 0 };
    appendFileSync(scanPath, JSON.stringify(row) + '\n');
    cached.set(n.id, row);
    if (++done % 100 === 0) console.error(`scanned ${done}/${todo.length}`);
  }

  // 3. Dates for link-primary candidates only (one extra call each).
  const datesPath = `${OUT}/dates.jsonl`;
  const dates = new Map(readJsonl(datesPath).map((r) => [r.id, r]));
  for (const r of cached.values()) {
    if (!r.kind.startsWith('link-primary') || dates.has(r.id)) continue;
    const b = await mcp.call('get-note-by-id', { id: r.id });
    const d = { id: r.id, created: b.data?.created ?? null, modified: b.data?.modified ?? null, locked: b.data?.passwordProtected ?? null };
    appendFileSync(datesPath, JSON.stringify(d) + '\n');
    dates.set(r.id, d);
  }

  // 4. Group and write the plan input.
  const live = [...cached.values()].filter((r) => notes.has(r.id)).map((r) => ({ ...r, ...(dates.get(r.id) ?? {}) }));
  const groups = groupByUrl(live);
  writeFileSync(`${OUT}/groups.json`, JSON.stringify({ generated: new Date().toISOString(), groups }, null, 1));

  // Dates for excluded link-with-text notes too, so the owner can opt them in knowingly.
  for (const r of live.filter((n) => n.kind === 'link-with-text' && !dates.has(n.id))) {
    const b = await mcp.call('get-note-by-id', { id: r.id });
    const d = { id: r.id, created: b.data?.created ?? null, modified: b.data?.modified ?? null, locked: b.data?.passwordProtected ?? null };
    appendFileSync(datesPath, JSON.stringify(d) + '\n');
    dates.set(r.id, d);
    r.modified = d.modified;
  }
  const excl = buildExclusions(live, { expected, enumerated: notes.size, notEnumerated: expected - notes.size, stalledFolders: stalled, recoveredBySearch: recovered });
  writeFileSync(`${OUT}/excluded.json`, JSON.stringify(excl, null, 1));

  const count = (k) => live.filter((r) => r.kind === k).length;
  console.log(JSON.stringify({
    expectedNotes: expected, enumerated: notes.size, notEnumerated: expected - notes.size, stalledFolders: stalled.length, recoveredBySearch: recovered,
    readThisRun: done, cachedTotal: live.length,
    kinds: { 'link-primary-x': count('link-primary-x'), 'link-primary-other': count('link-primary-other'), 'link-with-text': count('link-with-text'), 'candidate-no-url': count('candidate-no-url'), 'not-link': count('not-link'), unreadable: count('unreadable') },
    groups: groups.length, excludedLinkWithText: excl.linkWithText.length, candidatesNoUrl: excl.candidatesNoUrl.length, unreadable: excl.unreadable.length, truncated: excl.truncated.length, duplicateGroups: groups.filter((g) => g.duplicate).length, notesInDuplicateGroups: groups.filter((g) => g.duplicate).reduce((n, g) => n + g.notes.length, 0),
  }, null, 1));
} finally { mcp.close(); }
process.exit(0);
