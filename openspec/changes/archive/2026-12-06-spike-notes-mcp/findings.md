# Findings: Notes MCP spike

> **Rule:** this file records counts, timings and pass/fail only. No note titles, folder names, URLs, handles or body text. Exports go to `exports/` (gitignored).

Server under test: `apple-notes-mcp` v2.15.1 (sweetrb). Machine: macOS 27.2.

## 1. Tool map (task 1.1, desk review of README and docs/FULL-DISK-ACCESS.md)

Status: **desk research, not yet verified live.** Each row is checked in the trial sections below.

| Spec requirement | Candidate tools | Stated permission |
|---|---|---|
| Metadata inventory | `list-recent-notes` (id, title, folder, account, created, modified, locked, cursor) | **FDA** |
| | `list-notes` (returns only title and id, no dates) | Automation |
| | `get-note-details` (per note, includes created and modified) | Automation |
| | `query-notes` (date, folder, tag, word-count filters) | **FDA** |
| Resumable paging | `list-recent-notes` with `since` / `nextSince` cursor, up to 1000 rows per page | **FDA** |
| Locked flagged | `locked` field in `list-recent-notes`; `search-notes` `includeWordCount` returns null for locked | FDA (flag), Automation (partial) |
| Find by content signature | `search-notes` with `searchContent`, `query-notes` text conditions | DB search is FDA; AppleScript fallback is slow and can time out |
| Link URL and card data | `get-note-content` (HTML), `get-note-plaintext`, `get-note-markdown`, `list-attachments` (lists URLs "when available"), `list-attachments` with `includePaths` | HTML, plaintext, markdown and plain `list-attachments`: Automation. `includePaths`: **FDA** |
| Markdown export | `get-note-markdown` (single note) | Automation (checklist state needs FDA) |
| | `export-notes-markdown`, `export-notes-json` (note or folder) | **FDA** |
| Attachment export | `export-attachments`, `save-attachment`, `fetch-attachment` | `export-attachments` is **FDA** |
| Recoverable delete | `delete-note`, `batch-delete-notes` (move to Recently Deleted) | Automation; verified-copy guard needs FDA |
| Permission diagnostics | `get-capabilities` (no prompt), `doctor` (contacts Notes, can trigger the Automation prompt) | none |

### Desk predictions to test

- **Inventory without FDA is probably impractical for an agent.** `list-notes` returns no dates, so dates need one `get-note-details` call per note: about 805 calls. With FDA, `list-recent-notes` returns dates and cursors, 1000 rows per call. Test in 2.1 and 2.5.
- **Link URL may be reachable without FDA** through HTML body or plain `list-attachments`. Test in 2.7.
- **Folder export needs FDA.** Single-note export works without it.

### Permission model notes

- Notes Automation and FDA are independent grants.
- The responsible process for FDA is the host that launches the server. Launched by VS Code, that is VS Code; launched from a terminal, that terminal. Confirm with `doctor` in this client.
- An optional signed "permission broker" app can hold FDA instead of the host. Its own docs say it trusts every process running as the user, which is comparable exposure to granting FDA to Node. Not used in this spike.
- Server docs say every write needs an exact id plus a fresh content hash.

### Package check (before first run)

- Pinned version 2.15.1 exists on npm. Registry `latest` is 2.16.14, so the pin is deliberately behind. Do not move it without re-reading the changelog.
- Integrity: `sha512-rpfT3CDBQkfTcqmy1QJYIxFv/qAXqMYrA+tqlhD9CgODoltuc2KFKW5QfQu+5n1QgcZk6Am8zmAgtjspOd/X2g==`
- Runtime dependencies: 3 (`zod`, `turndown`, `@modelcontextprotocol/sdk`). No `postinstall` script. The only install hook is a `preinstall` that refuses npm inside a git checkout of the package's own repo, which does not apply to a registry install.
- `npx` re-resolves the pin from the registry on a cold cache. The integrity hash above is recorded so a swapped tarball can be detected by hand; npx does not enforce it.

## 2. Setup decisions

- **Full-inventory time ceiling: 5 minutes** for all 805 notes, set by the user on 2026-12-06 before any timings were taken. An inventory means metadata for every note: id, folder, created, modified, locked.
- Library size per `get-notes-stats`: 814 notes including 8 in Recently Deleted, so **806 live notes** (matches `doctor`, which reported 806 in the default account; the earlier user estimate was 805). One account (iCloud).
- Folders: 12 including Recently Deleted. Largest folder holds 566 notes (the default folder). A dedicated X-related folder holds 22 notes, so most X bookmark notes are likely elsewhere, probably in the default folder. Smallest folders hold 1 to 4 notes.
- Recent activity: 2 notes modified in 24h, 9 in 7 days, 20 in 30 days.
- Still pending for 1.3: locked-note count, attachment count, X bookmark count. These need per-note reads or the content-signature search (2.3, 2.6), so they are filled in there.

## 3. Trial 1.4 to 1.5: connection and baseline

- Server `apple-notes` appeared as a Project-scope server, status connected, after a window reload. No approval prompt was shown.
- `doctor`: healthy. Notes.app reachable, Automation granted, 1 account.
- **Full Disk Access: not granted.** Baseline is valid: Terminal and Parallels hold FDA on this Mac, but VS Code does not, and the server launched from VS Code did not inherit it.
- Server runs under Node from a version manager (asdf). Per `doctor`, an FDA grant on a Node path breaks when the Node version changes. Granting to VS Code itself avoids that.
- Node signature is stable (TCC grants persist across Node updates for the same binary).
- Optional Shortcuts bridges (native tags, background ops, markdown note creation) are not installed. Not needed for this spike.
- `get-capabilities` confirms the FDA-gated group includes `list-recent-notes`, `query-notes`, `export-notes-markdown`, `export-attachments` and `get-note-markdown` checklist annotations. Automation-only group includes `list-notes`, `search-notes`, `get-note-content`, `delete-note`, `move-note`.

## 4. Automation-only trial (in progress)

Tool calls in the agent do not report durations. Timings (2.5) need a script that drives the server directly; see notes below.

### Inventory fields (2.1, partial)

- `list-notes`: returns title and id only. No dates, no folder.
- `get-note-by-id`: id, title, created, modified, shared, `passwordProtected`. **No folder.** One call per note.
- `get-note-details`: same, but looks up by **title** (not unique), so unsuitable for inventory.
- **`search-notes` (title match, Automation only) returns `created`, `modified`, `folder`, `account`, id and title per match** in one call, with an empty `content` and no body. This is the cheapest way to get an inventory with dates and folder at Automation level. It does **not** return a locked flag. `limit` default is 50, so pass a higher limit.
- `list-notes` with `modifiedSince` works at Automation level and is usable for age bands: a 30-day window returned 19 live notes (stats said 20; boundary difference), a 7-day window returned 10 (stats said 9). Notes in Recently Deleted are excluded and reported as a count.
- Locked flag: only `passwordProtected` from `get-note-by-id` so far (per-note call). Not yet tested on a locked note.

### X bookmark detection by title (2.6, partial; titles only, bodies not yet checked)

- Notes saved from X are titled `Name (@handle)`, sometimes with a second title line `N likes · N replies`, sometimes `... on X`.
- One `search-notes` call for `(@` (title match) returned **52 notes** in a single response.
  - By folder: 21 in the default folder, 17 in one AI-related folder, 14 in the dedicated X folder (which holds 22 notes in total).
  - 12 carry the engagement line in the title, 3 end in "on X".
  - Created dates run from mid-2024 to this month; 50 of 52 were created in 2026.
  - Several authors were saved more than once.
- The X use case is therefore about 52 known notes at title level, not hundreds. A body-signature search may find more (notes whose title does not contain a handle). Not yet run.
- The domain search (`x.com`) has not been run.

### Link URL and card data extraction (2.7): URL recovery PASSES at Automation only

Tested on one card note and one link-text note (the two formats the user showed). No URLs, handles or titles recorded here.

| Item | Card note | Link-text note |
|---|---|---|
| URL in HTML (`get-note-content`) | yes, as an `href` and as visible link text | yes, as an `href` on both text lines |
| URL in Markdown (`get-note-markdown`) | yes, as a Markdown link | yes, as a Markdown link on both lines |
| URL in plain text (`get-note-plaintext`) | **no**: the card appears as one object-replacement character | **no**: only the author line and engagement line, each repeated |
| `list-attachments` | 1 attachment, with a `url` field and the card's `name` (author plus engagement line) | 0 attachments |
| Author | in title and body text | in title and body text |
| Card headline (the topic signal) | **not returned by any tool tried**: the attachment `name` is the author and engagement line, not the headline | not applicable (no card) |
| Saved date | note `created` (via `search-notes` or `get-note-by-id`) | same |

- **Output format matters:** plain text loses the URL in both formats. HTML or Markdown must be used.
- The URL carries tracking parameters (`?a=...&s=12`). The index should canonicalize by dropping the query string.
- URLs include the author handle and a post id, so grouping by author is possible from the URL alone.
- Both reads returned `richContentComplete: false` with a warning that the server tried to read `NoteStore.sqlite` and was denied: confirms FDA is off. The warning says links/native tags "may be missing". The HTML still contained the links, so the missing-metadata warning did not stop URL recovery.
- Card headline may only be reachable with FDA, via a database read. Not yet tested. The FDA doc does not list a tool that returns it.
- Consequence for the topic goal: with no headline and no tweet text in any note, topics cannot come from the notes themselves for most of these 52 notes. See the design's possible enrichment step.

### Detector comparison (2.6): counts

All searches ran at Automation only (`source: applescript`), none timed out, and each returned `created`, `modified` and `folder` per match with an empty body. Durations are not yet measured (see timing note).

| Detector | Matches | Notes |
|---|---|---|
| Title contains `(@` | 52 | All 52 also appear in the domain search |
| Body contains `x.com` (`searchContent`) | 71 | The 52 above plus 19 others |
| Body contains `twitter.com` | 4 | All older (2020 to 2023), titled "... on Twitter" or a news URL |
| Body contains `likes · ` | 37 | A subset of the 52; **misses 15**, including every note whose title already carries the engagement line |

- The domain search found link-text notes too, because the content search reads the HTML, where the URL is an `href`. The earlier prediction that a domain search would miss them was wrong for this note format.
- Of the 19 extra domain matches: 13 are titled "New Note" (probably bookmarks saved without a title), and 6 have unrelated titles (some are probably articles that merely mention an X link). These 19 need a user decision, per the design.
- Body signature search is the weakest detector. Domain search is the most complete. The title pattern is the cheapest and precise.
- Recommended detector for the later change: domain search for the candidate set, then confirm each candidate by reading HTML and extracting the `x.com` URL.
- Candidate set size: about 52 (title pattern) to 71 (domain), plus 4 older Twitter-era notes.

### Paging and export without FDA (2.2, 2.4)

| Call (Automation only) | Result |
|---|---|
| `list-recent-notes` (cursor paging) | Clear error, code `full_disk_access_missing`. **Paging with a cursor needs FDA.** |
| `export-notes-markdown`, single note | Clear error, code `no-full-disk-access` / `full_disk_access_missing`. Nothing written. |
| `export-notes-markdown`, folder (1-note folder) | **Returned a success-shaped receipt**: `count: 0`, `bytes: 0`, an `output` path, and a `skipped` list holding the note with code `no-full-disk-access`. **No error, and a 0-byte file WAS created at the output path** (corrected in section 5: my first check truncated the directory listing and wrongly reported no file). |
| `export-attachments` | Clear error, code `full_disk_access_missing`. Nothing written. |
| `get-note-markdown` (single note) | Works. Returns Markdown with links. Checklist state unavailable without FDA. |
| `list-attachments` (no `includePaths`) | Works. Returns attachment id, name and URL for a link card. |

- **Spec scenario "Export requires more permission than granted": FAIL for folder export.** The server returns an empty receipt with a per-note skip code instead of an error. A caller that only checks for an error would think the export succeeded.
- **Consequence for Thresh:** export success must be judged from `count`, `bytes`, the `skipped` list and the size of the output file (a 0-byte file exists after the failed run), never from the absence of an error or the existence of the file. Also, because the output path is create-only (`output_exists`), a failed run leaves a 0-byte file that blocks the retry until it is removed. This is the exact check the delete-after-export gate depends on, so it must be part of the later change's spec.
- Without FDA there is no cursor paging, no folder export and no attachment export. Inventory still works through `search-notes`, but with no cursor.
- The export tool has a built-in `obsidian` template that adds YAML front matter and copies attachments beside the output. It could not be tested without FDA. Relevant to the PKM export design.

### Sample of other X notes (2.8): format proportions and URL consistency

Read as Markdown at Automation only. Sample of 10 notes in total (8 new plus the 2 earlier).

| Format | Count in sample | URL recovered |
|---|---|---|
| Card note (title lines plus link card) | 1 | yes |
| Link-text note (author and engagement lines as hyperlinks) | 1 | yes |
| Bare-URL note, titled "New Note" (body is only the link) | 4 | yes |
| Bare-URL note, body is plain text (not a link) | 1 | yes (as text) |
| Title carries author and engagement line, body is only the link | 1 | yes |
| Older format: heading with title, heading with link | 1 | yes |
| User-labeled note: the user's own title text, then the link | 1 | yes |

- **URL recovered in 10 of 10.** No sample note had an image, comment or other extra content beyond the user-labeled one.
- **Most bookmark notes carry no topic text at all.** Only 1 of 10 had text the user wrote (a short label). Bare-URL notes have no author line either, but the author handle is in the URL path.
- Therefore, grouping into 5 to 8 topics needs enrichment (fetching post text) or a coarser rule (author, existing folder). Topics cannot come from the note text alone for roughly 9 in 10 of these notes. **Not tested:** whether enrichment works, or how the existing folders (one holds 17 X notes) overlap with topics.
- Canonicalization: URLs appear with and without `?a=...&s=12` or `?s=20` tracking parameters. The index should key on the post URL without the query string.
- The same author appears in several notes, and the same post may be saved twice. The index needs de-duplication by post id.

### Locked notes (2.3): blocked

The user has no locked notes, so the locked flag could not be tested on a real locked note. `get-note-by-id` exposes `passwordProtected`, which was `false` on the notes tested. Recorded as untestable here.

### Timings (2.5, 2.6), Automation only, 806 live notes

Measured with a throwaway script that drives the server over stdio (not in the repo). One server process, calls made sequentially. Single run each, so treat as indicative.

| Operation | Duration | Result |
|---|---|---|
| `search-notes` title `(@` (limit 1000) | 10.2 s | 52 matches, with dates and folder |
| `search-notes` body `x.com` | 15.2 s | 71 matches |
| `search-notes` body `likes · ` | 8.8 s | 37 matches |
| `search-notes` title `" "` (broad, to enumerate everything) | 30.0 s | **Error: hit Notes' 30 s limit** |
| `list-notes`, no filter (all notes) | **> 180 s** | **No response within my 180 s client limit** (run twice: once in the first harness run, once in the second probe's date-filter call) |
| `list-notes`, `modifiedSince` 2026-01-01 | **> 180 s** | **No response within 180 s** |
| `list-notes`, one folder (4, 25, 46, 75 notes) | 0.22 to 0.24 s each | ids and titles |
| `list-notes`, the 566-note folder | 0.25 s | ids and titles |
| `get-note-by-id` (dates, password flag), 25 calls | 10.1 s total, **405 ms mean** | one note per call |
| `get-note-markdown`, 10 calls | 2.0 s total, about 200 ms each | |
| `doctor` | 1.2 s | |

Observations:
- **Enumerating by folder is fast (about 3 s for all 12 folders).** Enumerating everything in one call, or by a wide date window, is not.
- A small `modifiedSince` window worked earlier (a 30-day window returned in the agent session); a window of about 11 months did not return in 180 s. Cost seems to scale with how many notes match.
- `search-notes` cost looks proportional to matches (about 0.2 s per match), and one call is capped at 30 s, so it can enumerate at most a few hundred notes per call, and it has no paging.

### Full-inventory verdict against the 5-minute ceiling (2.1)

Required fields: created, modified, folder, locked, no bodies. **No single Automation-only call returns all four.**

| Route | Estimated time for 806 notes | Verdict |
|---|---|---|
| `list-notes` per folder (about 3 s) plus `get-note-by-id` for every note (about 326 s at 405 ms each) | **about 5.5 minutes (extrapolated, not run end to end)** | Just over the ceiling, and 806 sequential calls |
| `list-notes` with no filter | does not return | fail |
| `search-notes` broad query | times out at 30 s | fail |
| `list-recent-notes` (1000 rows per call, with cursor) | not measurable here | needs FDA; to be timed in section 3 |

- **At Automation only, the full inventory does not meet the 5-minute ceiling.** Marginal at best. This is an extrapolation; the full per-note loop was not run.
- **Locked flag:** only `passwordProtected` from the per-note call. The user has no locked notes.
- **The X use case does not need a full inventory.** Candidate X notes (52 to 71) were found, with dates and folders, in 10 to 15 s.
- A future "delete old notes" use case does need modified dates for every note, so it leans toward FDA and `list-recent-notes`.
- iCloud sync activity was reported during the unfiltered `list-notes` call. It may have contributed to the slowness. Not isolated.

### 1.3 closure

- Locked notes: none (user-reported). Attachment count was not measured: it needs one call per note and is not required for go/no-go. Closed by agreement with the user.

## 5. FDA phase

### Deny rules (3.1): verified

- `.claude/settings.json` now denies reads of Messages, Mail, Safari, Cookies, AddressBook, CallHistoryDB, Keychains and `~/.ssh`, plus a few `cat`/`sqlite3` Bash patterns for Messages and Mail.
- **Read tool:** a read of a nonexistent file under the Messages folder and under the Mail folder were both refused with "denied by your permission settings" (distinct from the "outside the working directory" message a control path produced). The rule fires on the path, so it blocks even before FDA matters.
- **Bash tool:** `cat` of a path under Messages was denied (matches the explicit rule). `head` of the same path was also denied, so the Read deny rule appears to cover common Bash file readers as well.
- **Limits, not tested and not claimed:** deny rules are pattern-based. Interpreters and scripts (`node`, `python`, `osascript`) that open the files by other means may bypass them, and they do not restrict the MCP server process or any other process VS Code launches. They reduce exposure; they do not remove it.
- **Baseline probe before the FDA grant:** `ls` on the Messages and Safari folders from the Bash tool returned "Operation not permitted". After the grant this should change (and the deny rules should still stop Claude's own tools).

### FDA granted and verified (3.2)

- `doctor` reported Full Disk Access granted, and the database-backed feature groups moved to available. The Bash tool could list a protected folder it previously could not (first three filenames only, to confirm the grant). VS Code was relaunched after the grant, and the server restarted at that point.
- **Mistake to note:** one `query-notes has:url` call was run without a tight `limit` and returned metadata (titles, folders, dates) for 159 notes, mostly non-X link notes, into the transcript. Nothing was persisted. Later queries were narrowed.

### What FDA adds (repeat of 2.1 to 2.8)

| Check | Without FDA | With FDA |
|---|---|---|
| Body search for the domain | 15.2 s (AppleScript), 71 matches | **0.34 s**, same set |
| `query-notes` (boolean, `has:url`, `locked`, dates) | not available | **0.02 to 0.07 s** per call |
| `has:url` (link-preview cards) | not available | 159 notes carry a link card (X and non-X mixed), found in one call |
| Folder export, 22 notes | 0-byte file plus empty receipt | **0.64 s**: 22 notes, 8,115 bytes, 20 attachments, 19 assets placed, 1 flagged `missing_asset`. Counts match the folder. |
| Folder export, 75 notes | not tried | **1.4 s** |
| Single-note export with `obsidian` template | error | works: YAML front matter (`title`, `created`, `modified`, `folder`, `tags`, `note-id`), body, and the card preview as a PNG in an assets directory |
| `list-attachments` with `includePaths` | not available | works: returns the card thumbnail path |
| `get-note-structure` | not available | works: link kind (`card` vs `inline`), URL, attachment title |
| Card headline (topic text) | not exposed | **still not exposed.** The card's stored title is the author and engagement line, and the exported preview image is artwork only. A direct database read might hold the headline, but that would bypass the MCP server, so it was not tried. |
| Locked flag | `passwordProtected` per note | `locked` in every `list-recent-notes` row; 0 locked notes in what was listed |

- The `obsidian` template output has the card's link text split over two lines inside the Markdown link, which is cosmetic but may render oddly. The exported preview is the card thumbnail, not text.
- URLs and authors came out the same as before; FDA did not add any recoverable topic text.

### `list-recent-notes` stalls on one folder (reliability finding)

- `list-recent-notes` returns 0.02 to 0.05 s for pages of 10 to 300 rows, for every folder, **except one**: any call whose result includes that folder (the X-related folder of 22 notes) did not return within 20 to 180 s. That covers: no filter and limit 1000, newest-first with no `since`, `since` a recent date, the folder itself, and the tail page of a cursor walk.
- A folder-scoped `query-notes` for the same folder also stalled (20 s timeout), while whole-library `query-notes` calls (such as `has:url`) were fast, and the folder's export worked in 0.64 s.
- Likely cause: a single problematic note in that folder (the folder export flagged one `missing_asset` attachment). Not isolated and not proven.
- **Workaround that works:** list each of the other 10 folders separately with a 300-row page and the `since` cursor. 784 of 806 notes returned in **12 calls and about 0.3 s of tool time**, no errors, no duplicates, every row with created, modified, folder and locked.
- The 22 notes in the stalled folder are not covered by this route. They are reachable through `search-notes` (title or body), per-note reads and the folder export.
- Earlier AppleScript stalls on unfiltered `list-notes` may be a separate, sync-related issue (the server logged "iCloud sync activity detected" at the time).

### Inventory verdict against the 5-minute ceiling

| Route | Time | Coverage |
|---|---|---|
| Automation only (per-folder `list-notes` plus 806 `get-note-by-id` calls) | about 5.5 min (extrapolated) | all 806, but over the ceiling |
| **FDA: `list-recent-notes` by folder with cursor** | **about 0.3 s** | 784 of 806 (97 percent); stalled folder not covered |
| FDA: whole-library `query-notes` calls | under 0.1 s | covers all folders, but returns a capped, differently shaped row (no locked flag in the row) |

## 6. Delete and recover (4.1, 4.2), with FDA on

Library before: 566 in the default folder, 8 in Recently Deleted. One disposable note created, then:

| Step | Result |
|---|---|
| `create-note` | Created and verified; returned id and content hash |
| `delete-note` with a deliberately wrong hash | **Refused**: `revision_conflict`, `committed: false`. Nothing deleted. |
| `delete-note` with the correct hash | Succeeded. Recently Deleted went 8 to 9, default folder back to 566. `list-notes` on Recently Deleted showed the note with `inRecentlyDeleted: true`. |
| Database-backed read right after the delete (`get-note-structure`, `query-notes`) | **Stale**: still reported the note in the default folder with `inRecentlyDeleted: false`. AppleScript-based tools (`get-notes-stats`, `list-notes`) were correct immediately. |
| Restore with `move-note` back to the default folder | Worked, with a verified readback. Recently Deleted back to 8, default folder 567. **Content hash identical** to before the delete. |
| Second `delete-note` | Succeeded. Recently Deleted 9, default folder 566. |

- **Recoverable delete: PASS.** The note moves to Recently Deleted and `move-note` restores it with an identical hash. There is no dedicated restore tool; `move-note` does it.
- **Verify a delete with AppleScript-based tools, not database-backed ones.** The database view lagged right after the write.
- The server **refuses to delete a note already in Recently Deleted**, so Thresh cannot permanently delete through it. That is a safety feature, but permanent removal is manual (Notes.app) or happens when Notes auto-purges after its retention period.
- **Delete guard does not cover file exports.** `delete-note` requires an exact id and the content hash from a fresh read (stale reads are refused). Its optional "copy-then-retire" guard only checks that another **Notes** note still exists with a given hash. It cannot verify an exported file. **Thresh must check the exported file itself** (existence, size above zero, count of entries, every URL present) before calling delete.
- State at the end of this step: the test note is in Recently Deleted (9 there; 8 are the user's own older deletions). Permanent removal by hand was not done; see the open item below.

## 7. FDA revoked and verified (3.3)

- After revoking FDA and relaunching VS Code (the server restarted): `doctor` reports FDA not granted and the database feature group unavailable; the Safari folder probe is denied again; `list-recent-notes` fails with `full_disk_access_missing`.
- **Folder export reproduces the unsafe behavior:** a success-shaped receipt with `count: 0` and every note in `skipped` with `no-full-disk-access`, and a **0-byte output file left on disk**. The single-note export and attachment export fail with a clear error instead.
- FDA was on for roughly one hour of the session.

## 8. Conclusion

### Scorecard against the spec (`specs/notes-source/spec.md`)

| Requirement | Automation only | With FDA | Verdict |
|---|---|---|---|
| Metadata inventory without bodies | No single call has all fields. Best route (folder lists plus per-note reads) about 5.5 min, extrapolated | 784 of 806 notes in 12 calls, about 0.3 s, with created, modified, folder, locked and no bodies. The 22 notes in one folder are not covered (see the stall below) | **Pass with FDA, degraded without** |
| Find notes by content signature | 10 to 15 s (52 by title, 71 by domain). Domain search also finds link-text notes | 0.3 s | **Pass** |
| Link URL and card data extraction | URL recovered 10 of 10 notes, via HTML or Markdown (not plain text). Card headline not exposed | Same. Headline still not exposed | **URL: pass. Card headline: fail** |
| Resumable paging | Needs FDA (clear error) | Cursor paging works at 300 rows per page; stalls on the tail when it includes the problem folder | **Pass with FDA, with a defect** |
| Locked notes flagged and skippable | `passwordProtected` field exists | `locked` field exists | **Untested**: the user has no locked notes. Field present, `false` everywhere |
| Markdown export | Single note: pass (`get-note-markdown`). Folder and attachment export need FDA. **Folder export fails silently** (empty receipt plus 0-byte file) | All pass. `obsidian` template gives YAML front matter; card previews saved as thumbnails | **Pass with FDA. Single-note pass without. Folder export without FDA: fail (unsafe)** |
| Recoverable delete | Pass (works at Automation; the verified-copy guard that needs FDA does not apply to file exports) | Pass | **Pass** |
| Permission needs declared | Documented, and each gate observed | Grant, run, revoke cycle executed and verified | **Pass**, except the silent folder export |

### Permission table (observed)

| Capability | Automation | FDA |
|---|---|---|
| Search by title or body | yes (10 to 15 s) | yes (0.3 s) |
| Read note as HTML or Markdown (URL recovered) | yes | yes |
| `list-attachments` (card URL) | yes | yes, plus thumbnail paths |
| `get-note-by-id` (dates, password flag) | yes, 0.4 s each | yes |
| `list-recent-notes`, `query-notes` | no | yes |
| Single-note, folder and attachment export | no (folder: silent failure) | yes |
| `delete-note`, `move-note`, `create-note` | yes | yes |

### Go / no-go (criteria in design.md)

**GO** for `sweetrb/apple-notes-mcp` v2.15.1, with conditions.

Must-pass items:

| Item | Result |
|---|---|
| Metadata inventory with dates and locked flag | Pass with FDA (97 percent of notes). Locked flag present but untested on a real locked note |
| Locked notes skippable | Not verified (no locked notes) |
| Single-note Markdown export | Pass |
| Recoverable delete | Pass |
| Full inventory within the 5-minute ceiling | Pass with FDA; fail at Automation only (about 5.5 min estimated) |
| Find X notes by signature | Pass |
| Recover the URL from both X note formats | Pass, at Automation only |

Nice-to-have: card headline: **fail**; folder export, attachment export, resumable paging: pass with FDA.

**The X bookmark use case does not need FDA.** Finding the notes (15 s), reading the URL from the HTML, writing the index file ourselves, and deleting (`delete-note`, hash-guarded) all work at Automation level. FDA is only needed for a fast full-library inventory (the future "delete old notes" use case) and for the server's own exports.

### Conditions and risks for the next change

1. **Thresh must verify exports itself.** The delete guard cannot check files. Judge success by count, byte size above zero, the `skipped` list, and every URL present. A failed folder export leaves a 0-byte file and returns a normal-looking receipt.
2. **Do not rely on `list-recent-notes` without a per-folder strategy.** One 22-note folder stalls it. Cause not isolated.
3. **Topics cannot come from note text.** 9 of 10 sampled notes have no topic text, and no tool exposes the card headline. Real topic grouping needs an enrichment step (fetching post text, with a privacy decision), or a coarser rule (author handle, existing folder).
4. **Canonicalize and de-duplicate URLs.** Tracking parameters vary and the same post is saved more than once.
5. **Detect with the domain search, then confirm with the HTML.** 19 of the 71 domain matches are not obvious X bookmarks (generic "New Note" titles plus unrelated notes) and need a user decision.
6. **Verify deletes with AppleScript-based tools.** Database-backed reads lag right after a write.
7. **If FDA is used, keep the grant, run, revoke cycle.** Granting to VS Code covers everything it launches. The cycle took a quit and relaunch each way.
8. **Pinned at 2.15.1.** The registry `latest` is 2.16.14. Re-evaluate before upgrading.

### Fallback
Not needed. If this server became unsuitable, the backlog lists alternatives (for example, one with a plain `list-notes` plus per-note reads only).

### Open items
- Task 2.3 (locked notes): untestable, the user has no locked notes.
- Task 4.2: restore was verified. The test note was left in Recently Deleted and the user chose to let Notes auto-purge it, so the manual permanent removal was skipped by agreement.
