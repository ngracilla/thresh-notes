import { cells, urlsOf } from './review.mjs';
// Executor: applies approved decisions. Matter lines are saved and confirmed before any note is deleted; every note outcome
// goes to the manifest (the undo map); every line is stamped done or failed; finished lines are skipped on a rerun.

// Set the status cell (last column) of the table row whose ref cell is `ref`. Other rows, and refs that share a prefix, are untouched.
export function stampLine(text, ref, stamp) {
  const safe = String(stamp).replace(/[|\n\r]+/g, ' ').trim();
  return text.split('\n').map((line) => {
    const row = cells(line);
    if (!row || !row.some((c) => c === ref || c === `#${ref}`)) return line;
    row[row.length - 1] = safe;
    return `| ${row.join(' | ')} |`;
  }).join('\n');
}

export function stampedDone(text) {
  const done = new Set();
  for (const line of text.split('\n')) {
    const row = cells(line);
    const ref = row?.find((c) => /^#?n\d+$/.test(c));
    if (ref && row[row.length - 1] === 'done') done.add(ref.replace('#', ''));
  }
  return done;
}

const ABORT_CODES = new Set(['unauthorized', 'forbidden']);

// deps: { saveAndConfirm(url), deleteNote(noteId, plannedHash), record(row), mark(ref, stamp), isDone(ref), deletedNotes:Set, now() }
export async function executePlan({ decisions, plan, deps, limit = Infinity }) {
  const result = { done: 0, failed: 0, skipped: 0, kept: 0, aborted: null, lines: {} };
  let processed = 0;
  for (const ref of Object.keys(decisions)) {
    const { action } = decisions[ref];
    const item = plan.items[ref];
    if (!item) continue;
    if (action === 'keep') { result.kept++; continue; }
    if (deps.isDone(ref)) { result.skipped++; continue; }
    if (processed >= limit) continue;
    processed++;

    const urls = urlsOf(item);
    const matterItems = [];
    const row = (noteId, outcome) => deps.record({ at: deps.now(), ref, noteId, category: item.category, action, url: item.url, urls, matterItems, outcome });
    if (action === 'matter') {
      // Every link must be confirmed before any note goes. A retry is safe: Matter returns the existing item for a saved URL.
      let failure = null;
      for (const url of urls) {
        const m = await deps.saveAndConfirm(url);
        if (m.status !== 'completed') { failure = { ...m, url }; break; }
        matterItems.push({ url, itemId: m.itemId ?? null });
      }
      if (failure) {
        const reason = `Matter save ${failure.status}${failure.reason ? ` (${failure.reason})` : ''} for ${failure.url}; notes kept`;
        for (const id of item.noteIds) row(id, { status: 'kept', reason });
        deps.mark(ref, `failed: ${reason}`);
        result.failed++; result.lines[ref] = { status: 'failed', reason };
        if (ABORT_CODES.has(failure.code)) { result.aborted = `Matter rejected the token (${failure.code}); stopped`; break; }
        continue;
      }
    }

    const problems = [];
    for (const id of item.noteIds) {
      if (deps.deletedNotes.has(id)) { row(id, { status: 'deleted', reason: 'already deleted in an earlier run' }); continue; }
      const d = await deps.deleteNote(id, item.hashes?.[id]);
      row(id, d);
      if (d.status === 'deleted') deps.deletedNotes.add(id);
      else if (d.status !== 'gone') problems.push(`${d.status}${d.reason ? `: ${d.reason}` : ''}`);
    }
    if (problems.length) {
      const reason = problems.join('; ');
      deps.mark(ref, `failed: ${reason}`);
      result.failed++; result.lines[ref] = { status: 'failed', reason };
    } else {
      deps.mark(ref, 'done');
      result.done++; result.lines[ref] = { status: 'done' };
    }
  }
  return result;
}

// File-backed dependencies. State lives in `dir`: manifest.jsonl (every note outcome, the undo map), state.jsonl (line stamps),
// and the review file itself carries the visible stamps. Re-created on every run, so a rerun sees what earlier runs finished.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const readJsonl = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

export function fileDeps({ dir, reviewPath, saveAndConfirm, deleteNote, now = () => new Date().toISOString() }) {
  const manifestPath = `${dir}/manifest.jsonl`;
  const statePath = `${dir}/state.jsonl`;
  const stateDone = new Set();
  for (const s of readJsonl(statePath)) { if (s.stamp === 'done') stateDone.add(s.ref); else stateDone.delete(s.ref); }
  const stamped = existsSync(reviewPath) ? stampedDone(readFileSync(reviewPath, 'utf8')) : new Set();
  const deletedNotes = new Set(readJsonl(manifestPath).filter((r) => r.outcome?.status === 'deleted').map((r) => r.noteId));
  return {
    saveAndConfirm, deleteNote, deletedNotes, now,
    isDone: (ref) => stateDone.has(ref) || stamped.has(ref),
    record: (row) => appendFileSync(manifestPath, JSON.stringify(row) + '\n'),
    mark: (ref, stamp) => {
      appendFileSync(statePath, JSON.stringify({ at: now(), ref, stamp }) + '\n');
      if (stamp === 'done') stateDone.add(ref); else stateDone.delete(ref);
      if (existsSync(reviewPath)) writeFileSync(reviewPath, stampLine(readFileSync(reviewPath, 'utf8'), ref, stamp));
    },
  };
}
