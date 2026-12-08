# Thresh

Thresh is an AI-assisted tool for the end-of-month (or end-of-year) cleanup of Apple Notes. It finds notes that have piled up, groups them for you to review, and then moves or deletes them as you decide. It runs as a [Claude Code](https://claude.com/claude-code) workflow on your Mac.

The principle: **nothing happens unless you say so.** Thresh proposes; you decide; every change is recoverable.

## What it does today

The first workflow, **link consolidation**, handles notes that are mostly just a link: saved X (Twitter) posts and links to other sites that you meant to read later.

1. **Scan.** Thresh reads your notes and finds the ones that are primarily a link (a link and about 100 characters or less of your own text). Duplicates of the same link are grouped.
2. **Enrich.** For X posts it fetches the post text so it can be categorized. For other sites it uses only the note's own title and domain, and never contacts those sites.
3. **Categorize.** Claude sorts the links into 5 to 8 topic categories, plus a bucket for "couldn't get additional information".
4. **Review.** Thresh writes an editable markdown file, one table per category, with every link in each note on its row. Every category starts as `default: keep`. You set an action (`matter`, `delete` or `keep`) on a whole category or on single rows.
5. **Approve.** Thresh shows a summary of exactly what would happen and an approval code. Nothing changes until you approve that code, and editing the file afterwards invalidates it.
6. **Apply.** `matter` rows are saved to your [Matter](https://getmatter.com) reading queue, and the note is deleted only after Matter confirms it extracted every link on the row. `delete` rows go straight to Recently Deleted. Failures leave the note alone.

Work in batches: set a few rows, apply, come back later. Finished rows are marked `done` and skipped on reruns.

## Safety

- **Default is keep.** A blank, misspelled or missing action means keep.
- **Your own words are protected.** A note containing text you wrote never inherits a delete or a save from a section default.
- **Edited notes are never deleted.** A note is deleted only if it is unchanged since the scan, checked with a content hash at the moment of deletion.
- **Recoverable.** Deleted notes go to Recently Deleted (30 days). A manifest of every decision, with note IDs, is the undo map.
- **Matter confirms first.** If a save fails or stalls, the note is kept and the row is marked `failed`.

## What leaves your machine

- X post URLs go to X's public oEmbed endpoint to read the post text.
- Links you mark `matter` go to your own Matter account. Only the URL is sent, never note text.
- Nothing else. Other sites are not contacted, and note content is not uploaded anywhere by Thresh.

The review file, the working data and your Matter token live in gitignored files (`.thresh/`, `.env`). Do not commit them.

## Requirements

- macOS with the Apple Notes app
- [Claude Code](https://claude.com/claude-code)
- Node.js (no npm dependencies; the Notes server is fetched by `npx`)
- The [apple-notes-mcp](https://github.com/sweetrb/apple-notes-mcp) server, pinned in [.mcp.json](.mcp.json). Link consolidation needs only Automation access to Notes. It does not need Full Disk Access; see [Permissions](#permissions).
- A [Matter](https://getmatter.com) Pro account and API token, for the `matter` action

## Permissions

macOS has two separate permissions that matter here. They are independent: having one does not give you the other.

- **Automation (Notes).** Lets the server drive the Notes app. macOS asks for it the first time. Always required.
- **Full Disk Access (FDA).** Lets the server read the Notes database file directly. Off by default, and optional.

**Link consolidation does not need FDA.** Everything it does works with Automation alone: listing notes by folder, reading note bodies and link targets, and moving notes to Recently Deleted with a content-hash guard.

What FDA changes, as measured when the server was evaluated (see `openspec/changes/archive/2026-12-06-spike-notes-mcp/findings.md`):

| Capability | Automation only | With FDA |
|---|---|---|
| Read a note (HTML or Markdown, link targets) | yes | yes |
| List notes per folder | yes | yes |
| Dates for each note | one call per note (about 0.4 s each) | whole library in one paged call (under 1 s for ~800 notes) |
| Search note bodies | works but slow (10 to 15 s, and a broad term can time out) | fast (about 0.3 s) |
| Find notes by property (for example "has a link") | no | yes |
| Export notes to Markdown files | single note only. **Folder export without FDA fails silently:** it reports success and writes an empty file | yes |
| Edit a note's body (update or append) | no | yes |
| Create, move or delete a note | yes | yes |

You would need FDA for workflows Thresh does not do yet: a fast whole-library inventory with dates (for a "delete old notes" cleanup), or exporting notes to Markdown for another notes app. Thresh's own scan reads every body one at a time. Whether FDA speeds that up has not been measured.

FDA does not fix everything. In one real library, a single 22-note folder stalled the server's listing calls both with and without FDA.

**If you grant FDA:**
- Grant it to the app that launches the server: VS Code if you run Claude Code from VS Code, otherwise the terminal app. Quit and relaunch that app afterward for it to take effect.
- It is a wide grant. Everything running under that app can then read protected data such as Messages, Mail and Safari. This repo's [.claude/settings.json](.claude/settings.json) denies Claude those paths as a guard, but the cleaner pattern is grant, run, revoke: turn it on for the one job and off again.
- The server's `doctor` tool reports whether FDA is active in your session.

## Setup

1. Clone the repo and open it in Claude Code. Approve the `apple-notes` MCP server when prompted, and allow Automation access to Notes when macOS asks.
2. Create a `.env` file (it is gitignored) containing `MATTER_API_TOKEN=mat_...`. Generate the token in Matter's settings.

## Running it

Steps are Node scripts run from the repo root, normally driven by Claude Code:

```bash
node src/scan.mjs            # find link-primary notes (resumable; about 10 minutes for ~800 notes)
node src/enrich.mjs          # fetch X post text; use titles for other sites
node src/categories.mjs      # validate category assignments and write the classified list
node src/review.mjs build    # write .thresh/review.md
node src/refresh.mjs         # update the links in an existing review file, keeping your decisions (save and close it first)
node src/apply.mjs           # dry run: summary and approval code
node src/apply.mjs --approve CODE [--limit N]   # apply exactly that summary
npm test                     # unit tests
```

Category assignment is the one step Claude does by judgment: it writes `.thresh/categories.json` from the enriched list, and `categories.mjs` checks that every link has exactly one category.

There is not yet a single packaged command; see [backlog.md](backlog.md).

## How it was built

Thresh is developed spec-first with OpenSpec. Decisions, findings and requirements are in [openspec/](openspec/):

- `openspec/specs/`: the current requirements (what Thresh needs from the Notes server)
- `openspec/changes/archive/`: completed work, including two measurement spikes
  - `spike-notes-mcp`: whether Apple Notes can be read and changed safely through an MCP server (yes, with conditions)
  - `spike-link-notes`: what the notes in a real library actually are (about a quarter were primarily a link)
- `openspec/changes/link-consolidation/`: the link consolidation workflow described above

## Status

Early and in active use. Link consolidation works end to end and has been run on a real library in batches. Other cleanup ideas, such as stale fragments, old lists and work notes, are ranked in [backlog.md](backlog.md).

## License

MIT. See [LICENSE](LICENSE).
