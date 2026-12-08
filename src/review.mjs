// Review file: build the editable markdown file and its sidecar plan, and parse the edited file back into decisions.
// Usage: node src/review.mjs build [--out DIR]
//        node src/review.mjs parse [--out DIR]     (prints counts per action; writes decisions.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { FALLBACK } from './categories.mjs';

export const ACTIONS = ['matter', 'delete', 'keep'];
const OWN_WORDS_MARGIN = 60; // characters of body text beyond the title line before a note counts as having the owner's own words

const clean = (s, n) => String(s ?? '').replace(/[|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const day = (iso) => (iso ? String(iso).slice(0, 10) : '????-??-??');

// A note has the owner's own words when its body is noticeably longer than its title line.
export function hasOwnWords(note) {
  return (note.ownLen ?? 0) > (note.title ?? '').length + OWN_WORDS_MARGIN;
}

export const urlsOf = (item) => item.urls ?? [item.url];
export const urlCell = (urls) => urls.map((u) => u.replace(/\|/g, '%7C')).join('<br>');
export const flagsFor = (item) => [item.duplicate && 'dup', item.ownWords && '+words', urlsOf(item).length > 1 && `links:${urlsOf(item).length}`].filter(Boolean).join(' ');

// classified: [{url, category, usable, reason, text, author}], groups: [{url, host, x, notes:[...]}]
export function buildReview(classified, groups, now = new Date()) {
  const gby = new Map(groups.map((g) => [g.url, g]));
  const sections = new Map();
  for (const c of classified) {
    const g = gby.get(c.url);
    if (!g) continue;
    const modified = g.notes.map((n) => n.modified).filter(Boolean).sort().pop() ?? null;
    const item = {
      url: c.url, urls: [...new Set([c.url, ...g.notes.flatMap((n) => n.urls ?? [])])], category: c.category, noteIds: g.notes.map((n) => n.id), hashes: Object.fromEntries(g.notes.map((n) => [n.id, n.contentHash])),
      modified, source: g.x ? (c.author ?? 'X') : g.host, summary: clean(c.usable ? c.text : g.notes[0].title || c.reason, 90),
      duplicate: g.notes.length > 1, ownWords: g.notes.some(hasOwnWords), reason: c.usable ? null : c.reason, folder: g.notes[0].folder,
    };
    if (!sections.has(c.category)) sections.set(c.category, []);
    sections.get(c.category).push(item);
  }
  const order = [...sections.keys()].sort((a, b) => (a === FALLBACK) - (b === FALLBACK) || sections.get(b).length - sections.get(a).length);
  const plan = { generated: now.toISOString(), items: {}, sections: order.map((name) => ({ name, default: 'keep' })) };
  const out = [
    '# Thresh review: links in Notes', '',
    `Generated ${day(now.toISOString())}. Edit the **action** column in VS Code, save the file, then tell Claude to continue. Nothing is changed until you approve a summary.`, '',
    'Action column:', '',
    '- `matter`: save to Matter, then delete the note once Matter confirms',
    '- `delete`: delete the note (it goes to Recently Deleted, recoverable for 30 days)',
    '- `keep`: leave the note alone',
    '- blank: use the section default (move a row to another section to inherit that default)', '',
    'Every section starts with `default: keep`, so **nothing happens unless you set an action**: change a section\'s `default:` line to act on the whole section, or set the action cell of single rows. Work in batches: set a few, save, ask Claude to apply, then come back for more. Rows already done are skipped.', '',
    'Flags: `links:N` the row has N links, all shown (`matter` saves every one, `delete` removes the whole note); `dup` the same link is in more than one note (saved once, all notes handled together); `+words` the note has your own words, so a blank action means keep, never an automatic delete.',
    'Anything unclear, misspelled or missing means keep. The status column is filled in by Thresh; do not edit it, or the ref column.', '',
  ];
  let n = 0;
  for (const name of order) {
    const items = sections.get(name).sort((a, b) => (b.modified ?? '').localeCompare(a.modified ?? ''));
    out.push(`## ${name} (${items.length})`, 'default: keep', '', '| action | date | source | summary | url | ref | flags | status |', '|---|---|---|---|---|---|---|---|');
    for (const it of items) {
      const ref = `n${++n}`;
      plan.items[ref] = it;
      out.push(`|  | ${day(it.modified)} | ${clean(it.source, 24)} | ${it.summary} | ${urlCell(it.urls)} | ${ref} | ${flagsFor(it)} |  |`);
    }
    out.push('');
  }
  return { text: out.join('\n'), plan };
}

const SECTION = /^##\s+(.*?)(?:\s+\(\d+\))?\s*$/;
const DEFAULT = /^default:\s*(\S*)\s*$/i;
const REF = /^#?(n\d+)$/;
const SEPARATOR = /^:?-{2,}:?$/;

// Cells of a markdown table row: `| a | b |` -> ['a', 'b']. Returns null when the line is not a table row.
export function cells(line) {
  const t = line.trim();
  return t.startsWith('|') ? t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()) : null;
}

// Resolution: the line's own action, else the section default, else keep. A note with the owner's own words never inherits matter or delete.
export function parseReview(text, plan) {
  const decisions = {};
  const problems = [];
  let defaultAction = 'keep';
  let section = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const s = SECTION.exec(line);
    if (s && line.startsWith('## ')) { section = s[1]; defaultAction = 'keep'; continue; }
    const d = DEFAULT.exec(line);
    if (d && section) {
      const w = d[1].toLowerCase();
      if (ACTIONS.includes(w)) defaultAction = w; else { defaultAction = 'keep'; problems.push(`section "${section}": unknown default "${d[1]}", treated as keep`); }
      continue;
    }
    const row = cells(line);
    if (!row) continue;
    if (row.every((c) => SEPARATOR.test(c)) || row[0].toLowerCase() === 'action') continue;
    const refCell = row.find((c) => REF.test(c));
    if (!refCell) { problems.push('a table row has no ref and was ignored'); continue; }
    const ref = REF.exec(refCell)[1];
    const item = plan.items[ref];
    if (!item) { problems.push(`${ref}: not in the plan, ignored`); continue; }
    const word = row[0];
    const w = word.toLowerCase();
    let action, why;
    if (ACTIONS.includes(w)) { action = w; why = 'line'; }
    else if (w === '' || w === '-') {
      if (item.ownWords) { action = 'keep'; why = 'own words: no inherited action'; }
      else { action = defaultAction; why = `section default (${section ?? 'none'})`; }
    } else { action = 'keep'; why = 'unknown action'; problems.push(`${ref}: unknown action "${word}", treated as keep`); }
    decisions[ref] = { action, why, section };
  }
  for (const ref of Object.keys(plan.items)) if (!decisions[ref]) decisions[ref] = { action: 'keep', why: 'line missing' };
  return { decisions, problems };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2];
  const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '.thresh';
  if (mode === 'build') {
    const classified = JSON.parse(readFileSync(`${OUT}/classified.json`, 'utf8'));
    const { groups } = JSON.parse(readFileSync(`${OUT}/groups.json`, 'utf8'));
    const { text, plan } = buildReview(classified, groups);
    writeFileSync(`${OUT}/review.md`, text);
    writeFileSync(`${OUT}/plan.json`, JSON.stringify(plan, null, 1));
    console.log(JSON.stringify({ lines: Object.keys(plan.items).length, sections: plan.sections.length, flagged: { dup: Object.values(plan.items).filter((i) => i.duplicate).length, ownWords: Object.values(plan.items).filter((i) => i.ownWords).length } }));
  } else if (mode === 'parse') {
    const plan = JSON.parse(readFileSync(`${OUT}/plan.json`, 'utf8'));
    const { decisions, problems } = parseReview(readFileSync(`${OUT}/review.md`, 'utf8'), plan);
    writeFileSync(`${OUT}/decisions.json`, JSON.stringify(decisions, null, 1));
    const counts = {};
    for (const d of Object.values(decisions)) counts[d.action] = (counts[d.action] ?? 0) + 1;
    console.log(JSON.stringify({ lines: Object.keys(decisions).length, counts, problems }, null, 1));
  }
}
