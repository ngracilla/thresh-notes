## Why

About a quarter of the Apple Notes library (196 of 798 readable notes) is primarily a link: a saved X post or a link to another site with at most about 100 characters of the owner's own text. They are scattered across folders and carry no topic. The owner wants them sorted into a few categories, then either moved to Matter for later reading or deleted, as part of the end-of-month cleanup. The `spike-notes-mcp` spike showed the Notes side is feasible. The `spike-link-notes` spike measured the population (70 X notes, 126 other-site notes, 43 more with substantial own text) and a Matter API test showed that Matter extracts an X Article in about 10 seconds.

## What Changes

- Thresh finds notes that are primarily a link: any note with a link and at most about 100 characters of own text (the threshold measured in the spike). X notes are recognized by title signature and domain; other-site notes by link alone. Notes with a link and more own text are left out unless the owner opts them in.
- Thresh recovers each URL, normalizes it, and groups notes by canonical URL so duplicates are handled together.
- For categorization, X posts use X oEmbed text; other-site notes use only what is already in Notes (the note title, link-card name and domain). No other-site pages are fetched.
- Thresh writes an editable review file with 5 to 8 topic categories plus one "couldn't get additional information" category. Each category has a default action, and each line shows the last-modified date so old links stand out and can be overridden to `matter`, `delete` or `keep`.
- After the owner approves a summary of counts, Thresh saves `matter` lines to Matter (queue), waits until Matter confirms extraction, and only then moves the note to Recently Deleted. `delete` lines go straight to Recently Deleted.
- Failures leave the note in place and mark the line. Reruns skip finished lines.
- No Obsidian or other PKM export. Matter replaces the index for this use case.

## Capabilities

### New Capabilities
- `link-triage`: finding link-primary notes (X and other sites), categorizing them, and applying the owner's decisions to Notes safely.
- `matter-destination`: saving URLs to the owner's Matter queue and confirming extraction before the source note is removed.

### Modified Capabilities

None. `notes-source` stays as is; this change consumes it.

## Impact

- New Thresh workflow (Claude Code) and local files: review file, sidecar `plan.json`, `.env` with the Matter token. All gitignored.
- New external calls: X oEmbed (sends X post URLs to X) and the Matter API (sends URLs to the owner's own account). No calls to other sites.
- Notes writes: hash-guarded deletes via the Notes MCP (Recently Deleted, recoverable for 30 days).
- Requires Matter Pro and an API token. Full Disk Access is not required.
- Supersedes the earlier X-only scope; this change was renamed from `x-bookmark-consolidation`.
