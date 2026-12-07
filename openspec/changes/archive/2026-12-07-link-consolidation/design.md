## Context

See proposal.md for motivation. The `notes-source` spec and the archived `spike-notes-mcp` findings establish what works: Automation-level access is enough for this use case (search by title or domain, `get-note-content` for link URLs, hash-guarded `delete-note` to Recently Deleted). The `spike-link-notes` findings measured the population: 239 notes contain a link, 196 have at most about 100 characters of own text (70 X, 126 other sites), other-site links are a long tail of hostnames, mostly old, and 88 of 126 have a descriptive title. Matter's API was checked against its docs and one real save: a 5,456-word X Article completed in about 10 seconds; saves are limited to 10 per minute; a save that cannot be extracted stays `processing`.

## Goals / Non-Goals

**Goals:**
- One review pass in an editable file, then a safe automatic apply.
- Nothing is removed from Notes unless it is confirmed in Matter or the owner explicitly chose `delete`.

**Non-Goals:**
- Obsidian or any PKM export (deferred; see backlog.md).
- Fetching X through mirrors or direct page scraping, and fetching pages from other sites for titles or descriptions (a possible later addition).
- Notes that are not primarily links (fragments, lists, work notes, and so on) and bulk age-based deletion; see backlog.md for those use cases.
- Tagging items in Matter (possible later through its tag endpoint).

## Decisions

1. **Scope is every primarily-link note, not only X.** The threshold is about 100 characters of own text, taken from the break in the measured distribution. X is a source with extra signals (handle, oEmbed text), not a separate flow. Alternative: X only; rejected because it covers about a third of the link-primary notes.
2. **Local-only signal for other sites.** Their category comes from the note title, link-card name and domain; no requests go to those sites. Alternative: fetch each page's title and description for better categories; rejected as the default because it contacts every site the owner has bookmarked, and Matter extracts full content after approval anyway.
3. **Categorize before saving (not save-then-categorize).** Categories come from oEmbed text, author and folder. Nothing reaches Matter until a line is marked `matter`, so deleted bookmarks never touch the reading queue. Alternative: save everything first and categorize from Matter titles; rejected because unreviewed saves would sit in the queue.
4. **Review file plus sidecar.** The human-readable file holds actions; a gitignored `plan.json` holds content hashes, canonical URLs and enrichment text. Each section is a markdown table (a bullet or plain line would render as a list or merge into one paragraph in a markdown editor) with an action column where blank means the section default and a status column Thresh fills in. Moving a row between sections changes its inherited default. Alternative: an interactive prompt per note; rejected as slower for 50+ items.
5. **Two gates.** Gate 1: owner approves counts before any write. Gate 2: Matter confirmation before each Notes delete. Failed or unconfirmed saves keep the note.
6. **Duplicates share one save.** The canonical URL goes to Matter once; all notes with that URL are handled together.
7. **Conservative defaults: nothing happens unless the owner sets it.** Every section is generated with `default: keep`; the owner turns on `matter` or `delete` for a whole section or single rows, in as many batches as they like. Unknown action means `keep`; notes with the owner's words never inherit `delete`; ambiguous candidates default to `keep`.
8. **Idempotent state.** Each line is stamped `done` or `failed: reason`. Matter's duplicate-URL behavior makes saves safe to retry.

9. **Implementation form: Node scripts plus Claude orchestration.** Zero-dependency Node ESM in `src/` drives the Notes MCP over stdio (the server pin is read from `.mcp.json`) and does the deterministic work: scan, canonicalize, group, review-file parse, apply. Tests use `node:test`. Claude does the topic categorization and runs the flow from a slash command. Alternatives: Claude calling MCP tools directly (nothing testable for parsing and idempotent apply), or Python (new harness).
10. **Scan reads every body, resumably.** Without Full Disk Access a broad body search (`http`) errors at 30 s, so candidates cannot be prefiltered. The scan reads each note once (about 0.65 s per note, about 9 minutes for 806 notes), caches results by note ID in `.thresh/`, and fetches dates only for link-primary candidates. Full Disk Access would shorten it but is not required.

## Risks / Trade-offs

- [Other-site notes with only a URL for a title cannot be categorized] → They go to the fallback category; the spike found 9 of 126.
- [Old other-site links (most were last modified 2023 or earlier) may be dead, so Matter extraction may fail] → Gate 2 keeps those notes; the review file shows dates so the owner can choose `delete`.
- [oEmbed gives no text for X Articles, so they cluster in the fallback category] → They still go to Matter if the owner approves; Matter extracted the tested article fully.
- [Matter may extract some posts poorly (old, deleted, image-only)] → Gate 2 keeps those notes in Notes.
- [oEmbed shares each post URL with X] → Limited to canonical post URLs; no note text. Owner already approved this for their URLs.
- [Detectors miss some notes (the X title detector alone missed 19 of 70)] → Use link presence and own-text length as the main test, with the X title and domain signals as additions; ambiguous cases are shown for review.
- [Matter token has full library access and only one can be active] → Local gitignored `.env`; never printed.
- [Notes edited between review and apply] → Hash guard at delete time.

## Open Questions

- How to treat notes already filed in topic folders: current lean is the same as raw saves, with the folder used as a topic hint.
- Whether to add optional page-title fetching for other sites if local signals prove too coarse.
