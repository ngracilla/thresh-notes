## 1. Setup

- [x] 1.1 Review the apple-notes-mcp v2.15.1 tool list and README, and record the tools relevant to each spec requirement and their stated permission needs in findings.md
- [x] 1.2 Add `exports/` and `.claude/settings.local.json` to `.gitignore`, and create findings.md with a rule header: counts, timings and pass/fail only, no note titles or content
- [x] 1.3 Record the real library breakdown (805 notes total; folders, locked notes, attachments, and the X bookmark count) and set the full-inventory time ceiling in findings.md before taking any timings
- [x] 1.4 Add `.mcp.json` pinning apple-notes-mcp@2.15.1 and verify the server appears connected in `/mcp`
- [x] 1.5 Confirm Full Disk Access is off for the host app (terminal or VS Code), grant Automation to Notes only, and verify a trivial read tool call succeeds

## 2. Automation-only trial

Failures caused by a missing permission are expected findings, not blockers: record the error and the permission it names.

- [x] 2.1 Run a metadata inventory and verify entries have created, modified, folder, locked and no bodies
- [x] 2.2 Page through the library with a cursor, stop midway, resume, and verify no gaps or duplicates, or record that paging needs FDA
- [ ] 2.3 Verify locked notes are flagged and skipped, and record how
- [x] 2.4 Export one note, one note with an attachment, and one folder as Markdown into `exports/`, and record for each whether it works, errors with a permission message, or degrades
- [x] 2.5 Record inventory and export timings at real library size (805 notes)
- [x] 2.6 Search for X bookmark notes by text signature (an `(@handle)` line plus a `likes · replies` line), then separately by domain (`x.com`, `twitter.com`, `t.co`). Record both counts, the difference, and the time taken
- [x] 2.7 Using one known card note and one known link-text note, read each as HTML, plain text and Markdown, and list its attachments. Record for each whether the URL, card title and author are returned, in which tool, output format and field
- [x] 2.8 Read a small sample of other X notes (a few, chosen to include one with extra content such as an image or comment). Sort them into card notes, link-text notes and other, and record the proportions and how consistent the URL data is

## 3. Full Disk Access trial

- [x] 3.1 Add deny rules for sensitive `~/Library` paths in `.claude/settings.json` and verify they block a read
- [x] 3.2 Grant FDA and relaunch the host app, repeat 2.1 to 2.8, and record what changes in capability and timing
- [x] 3.3 Revoke FDA, fully quit and relaunch the host app, and verify FDA-gated capabilities fail with a permission error rather than returning less data

## 4. Delete and recover

- [x] 4.1 Create one disposable test note, delete it through the server, and verify it is in Recently Deleted
- [x] 4.2 Restore it, then remove it by hand, and verify the library has no leftover test notes

## 5. Conclusion

- [x] 5.1 Write findings.md with pass/fail per spec requirement, the permission table and timings against the ceiling
- [x] 5.2 Confirm the trial changed no notes beyond the test note, and that `git status` shows no exported note content staged or tracked
- [x] 5.3 Record go/no-go against the criteria in design.md and, if no-go, the fallback, and update backlog.md accordingly
