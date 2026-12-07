// Guarded delete: a note is deleted only if it is unchanged since the scan, and the delete itself carries the revision token
// so the server re-checks atomically. Notes go to Recently Deleted (recoverable for 30 days), never deleted permanently.

const conflictIn = (r) => /revision_conflict|changed since|hash/i.test(`${r.text ?? ''} ${JSON.stringify(r.data ?? {})}`);

// mcp: {call(name, args, timeoutMs)}. plannedHash: contentHash recorded at scan time.
// Returns {status: 'deleted'|'conflict'|'gone'|'failed'|'uncertain', reason?}.
export async function deleteGuarded(mcp, noteId, plannedHash) {
  const read = await mcp.call('get-note-content', { id: noteId }, 60000);
  if (!read.ok || !read.data?.contentHash) {
    return /not found|no note|does not exist/i.test(read.text ?? '')
      ? { status: 'gone', reason: 'note no longer exists' }
      : { status: 'failed', reason: read.timedOut ? 'read timed out' : 'could not read the note before deleting' };
  }
  const current = read.data.contentHash;
  if (plannedHash && current !== plannedHash) return { status: 'conflict', reason: 'note changed after the scan; kept' };
  const del = await mcp.call('delete-note', { id: noteId, expectedContentHash: current, timeoutSeconds: 60 }, 90000);
  if (del.ok) return { status: 'deleted' };
  if (del.timedOut) return { status: 'uncertain', reason: 'delete timed out; read the note before any retry' };
  if (conflictIn(del)) return { status: 'conflict', reason: 'note changed while deleting; kept' };
  return { status: 'failed', reason: (del.text || 'delete refused').slice(0, 200) };
}
