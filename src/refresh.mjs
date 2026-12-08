// Refresh the links shown in an existing review file without touching the owner's decisions. Reads Notes; changes nothing there.
// Usage: node src/refresh.mjs [--out DIR] [--dry-run]
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { canonicalUrl, extractUrls } from './links.mjs';
import { parseReview, urlsOf, urlCell, flagsFor } from './review.mjs';
import { stampedDone } from './execute.mjs';

// reads: Map noteId -> {urls, hash} for notes that could be read. cached: Map noteId -> urls from the scan, used otherwise.
// Only the url and flags cells of matching rows change. Planned content hashes are never updated, so the delete guard holds.
export function refreshReview({ text, plan, reads, cached = new Map(), doneRefs = new Set() }) {
  const { decisions } = parseReview(text, plan);
  const next = structuredClone(plan);
  const report = { pending: [], finished: [], edited: [], unreadable: [], notUpdated: [] };
  const changed = new Set();
  for (const [ref, item] of Object.entries(next.items)) {
    const done = doneRefs.has(ref);
    const found = [];
    for (const id of item.noteIds) {
      const r = reads.get(id);
      found.push(...(r?.urls ?? cached.get(id) ?? []));
      if (done) continue;
      if (!r) report.unreadable.push(ref);
      else if (item.hashes?.[id] && r.hash !== item.hashes[id]) report.edited.push(ref);
    }
    if (!found.length) continue;
    const before = urlsOf(item);
    const unique = [...new Set(found)];
    const urls = unique.includes(item.url) ? [item.url, ...unique.filter((u) => u !== item.url)] : unique;
    const added = urls.filter((u) => !before.includes(u));
    const removed = before.filter((u) => !urls.includes(u));
    if (!added.length && !removed.length) continue;
    item.urls = urls;
    changed.add(ref);
    report[done ? 'finished' : 'pending'].push({ ref, action: decisions[ref].action, added, removed });
  }
  const written = new Set();
  const lines = text.split('\n').map((line) => {
    const parts = line.split('|');
    const ref = /^\s*#?(n\d+)\s*$/.exec(parts[6] ?? '')?.[1];
    if (parts.length !== 10 || !changed.has(ref)) return line;
    written.add(ref);
    parts[5] = ` ${urlCell(urlsOf(next.items[ref]))} `;
    parts[7] = ` ${flagsFor(next.items[ref])} `;
    return parts.join('|');
  });
  report.notUpdated = [...changed].filter((ref) => !written.has(ref));
  report.edited = [...new Set(report.edited)];
  report.unreadable = [...new Set(report.unreadable)];
  return { text: lines.join('\n'), plan: next, report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--out');
  const OUT = i > 0 ? process.argv[i + 1] : '.thresh';
  const dry = process.argv.includes('--dry-run');
  const { connect } = await import('./mcp.mjs');
  const plan = JSON.parse(readFileSync(`${OUT}/plan.json`, 'utf8'));
  const { groups } = JSON.parse(readFileSync(`${OUT}/groups.json`, 'utf8'));
  const cached = new Map(groups.flatMap((g) => g.notes.map((n) => [n.id, n.urls])));
  const reads = new Map();
  const mcp = await connect();
  try {
    for (const id of new Set(Object.values(plan.items).flatMap((it) => it.noteIds))) {
      const r = await mcp.call('get-note-content', { id }, 60000);
      if (r.ok && r.data?.contentHash) reads.set(id, { hash: r.data.contentHash, urls: [...new Set(extractUrls(r.data).map(canonicalUrl).filter(Boolean))] });
    }
  } finally { mcp.close(); }
  // Read the file after the slow note reads, so edits saved in the meantime are kept.
  const text = readFileSync(`${OUT}/review.md`, 'utf8');
  const doneRefs = stampedDone(text);
  if (existsSync(`${OUT}/state.jsonl`)) for (const l of readFileSync(`${OUT}/state.jsonl`, 'utf8').split('\n').filter(Boolean)) { const s = JSON.parse(l); if (s.stamp === 'done') doneRefs.add(s.ref); }
  const r = refreshReview({ text, plan, reads, cached, doneRefs });
  if (!dry) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    for (const f of ['review.md', 'plan.json']) copyFileSync(`${OUT}/${f}`, `${OUT}/${f}.bak-${stamp}`);
    writeFileSync(`${OUT}/review.md`, r.text);
    writeFileSync(`${OUT}/plan.json`, JSON.stringify(r.plan, null, 1));
  }
  console.log(JSON.stringify({ dryRun: dry, notesRead: reads.size, ...r.report }, null, 1));
  process.exit(0);
}
