// Apply gate (gate 1): resolve the edited review file, show a summary, and run the executor only when the exact summary is approved.
// Usage: node src/apply.mjs                 dry run: prints the summary and its approval code, changes nothing
//        node src/apply.mjs --approve CODE  runs the apply steps if CODE matches the current review file
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseReview, urlsOf } from './review.mjs';

const SAVES_PER_MINUTE = 10;

// doneRefs: refs finished in earlier runs; they are reported separately and not counted as work still to do.
export function summarize(plan, decisions, problems = [], doneRefs = new Set()) {
  const byAction = { matter: { groups: 0, notes: 0 }, delete: { groups: 0, notes: 0 }, keep: { groups: 0, notes: 0 } };
  let alreadyDone = 0;
  const byCategory = {};
  let ownWordsKept = 0, unclearKept = 0, matterSaves = 0, multiLinkActioned = 0;
  for (const [ref, d] of Object.entries(decisions)) {
    const item = plan.items[ref];
    if (!item) continue;
    if (doneRefs.has(ref) && d.action !== 'keep') { alreadyDone++; continue; }
    byAction[d.action].groups++;
    if (d.action === 'matter') matterSaves += urlsOf(item).length;
    if (d.action !== 'keep' && urlsOf(item).length > 1) multiLinkActioned++;
    byAction[d.action].notes += item.noteIds.length;
    const cat = (byCategory[item.category] ??= { matter: 0, delete: 0, keep: 0 });
    cat[d.action]++;
    if (d.action === 'keep' && /own words/.test(d.why)) ownWordsKept++;
    if (d.action === 'keep' && /unknown|unreadable|missing/.test(d.why)) unclearKept++;
  }
  const dupGroups = Object.entries(decisions).filter(([ref]) => plan.items[ref]?.duplicate).length;
  return {
    byAction, byCategory, alreadyDone, ownWordsKept, unclearKept, duplicateGroups: dupGroups, problems,
    notesDeleted: byAction.matter.notes + byAction.delete.notes,
    matterSaves, multiLinkActioned,
    estimatedSaveMinutes: Math.ceil(matterSaves / SAVES_PER_MINUTE),
  };
}

// A short code for the exact set of decisions. Any edit that changes what would happen changes the code.
export function approvalCode(plan, decisions) {
  const rows = Object.keys(decisions).sort().map((ref) => [ref, decisions[ref].action, plan.items[ref] ? urlsOf(plan.items[ref]) : null, [...(plan.items[ref]?.noteIds ?? [])].sort()]);
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 8);
}

export function formatSummary(s, code) {
  const a = s.byAction;
  const lines = [
    'Thresh apply summary',
    `  matter : ${a.matter.groups} rows, ${s.matterSaves} links to save (${a.matter.notes} notes deleted after Matter confirms each save)`,
    `  delete : ${a.delete.groups} rows (${a.delete.notes} notes moved to Recently Deleted)`,
    `  keep   : ${a.keep.groups} rows (${a.keep.notes} notes untouched)`,
    `  total notes that would be deleted: ${s.notesDeleted}`,
    `  rows with an action that hold more than one link: ${s.multiLinkActioned}`,
    `  already done in earlier runs (skipped): ${s.alreadyDone}`,
    `  estimated save time: about ${s.estimatedSaveMinutes} minutes (Matter allows ${SAVES_PER_MINUTE} saves per minute)`,
    `  kept because they have your own words: ${s.ownWordsKept}; kept because the action was unclear or missing: ${s.unclearKept}; duplicate groups: ${s.duplicateGroups}`,
    '', '  per category (matter / delete / keep):',
    ...Object.entries(s.byCategory).map(([c, v]) => `    ${c}: ${v.matter} / ${v.delete} / ${v.keep}`),
  ];
  if (s.problems.length) lines.push('', '  problems found in the file (treated as keep):', ...s.problems.map((p) => `    ${p}`));
  lines.push('', `  approval code: ${code}`, '  Nothing has been changed. To apply exactly this, run again with --approve ' + code);
  return lines.join('\n');
}

// Returns {executed, summary, code, reason?}. execute(decisions, plan) is called only when `approve` equals the current code.
export async function runApply({ reviewText, plan, approve, execute, doneRefs = new Set() }) {
  const { decisions, problems } = parseReview(reviewText, plan);
  const summary = summarize(plan, decisions, problems, doneRefs);
  const code = approvalCode(plan, decisions);
  if (!approve) return { executed: false, summary, code, reason: 'dry run: no approval code given' };
  if (approve !== code) return { executed: false, summary, code, reason: 'approval code does not match the current review file; review the new summary' };
  if (summary.notesDeleted === 0 && summary.matterSaves === 0) return { executed: false, summary, code, reason: 'nothing to apply' };
  const result = await execute(decisions, plan);
  return { executed: true, summary, code, result };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const OUT = '.thresh';
  const arg = (n) => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : null; };
  const limit = arg('--limit') ? Number(arg('--limit')) : Infinity;
  const plan = JSON.parse(readFileSync(`${OUT}/plan.json`, 'utf8'));
  const execute = async (decisions) => {
    const [{ connect }, { loadToken, createClient }, { deleteGuarded }, { executePlan, fileDeps }] = await Promise.all([
      import('./mcp.mjs'), import('./matter.mjs'), import('./notes-delete.mjs'), import('./execute.mjs'),
    ]);
    const mcp = await connect();
    try {
      const matter = createClient({ token: loadToken() });
      await matter.me(); // fail before any change if the token is missing or rejected
      const deps = fileDeps({ dir: OUT, reviewPath: `${OUT}/review.md`, saveAndConfirm: (u) => matter.saveAndConfirm(u), deleteNote: (id, hash) => deleteGuarded(mcp, id, hash) });
      const r = await executePlan({ decisions, plan, deps, limit });
      return r;
    } finally { mcp.close(); }
  };
  const reviewText = readFileSync(`${OUT}/review.md`, 'utf8');
  const { stampedDone } = await import('./execute.mjs');
  const r = await runApply({ reviewText, plan, approve: arg('--approve'), execute, doneRefs: stampedDone(reviewText) }).catch((e) => ({ error: e.message }));
  if (r.error) { console.error(r.error); process.exit(2); }
  console.log(formatSummary(r.summary, r.code));
  if (!r.executed) console.log(`\n(${r.reason})`);
  else {
    const x = r.result;
    console.log(`\nApplied: ${x.done} done, ${x.failed} failed, ${x.skipped} already done and skipped, ${x.kept} kept.${x.aborted ? ' STOPPED: ' + x.aborted : ''}`);
    for (const [ref, l] of Object.entries(x.lines)) if (l.status === 'failed') console.log(`  ${ref}: ${l.reason}`);
    console.log('Manifest (undo map): .thresh/manifest.jsonl. Restore a deleted note from Recently Deleted in Notes within 30 days.');
  }
  process.exit(0);
}
