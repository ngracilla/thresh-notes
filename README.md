# Thresh

Thresh is an AI-assisted tool for the end-of-month (or end-of-year) cleanup of Apple Notes. It finds notes that have piled up, groups them for you to review, and then moves or deletes them as you decide. It runs as a [Claude Code](https://claude.com/claude-code) workflow on your Mac.

The principle: **nothing happens unless you say so.** Thresh proposes; you decide; every change is recoverable.

## What it does today

The first workflow, **link consolidation**, handles notes that are mostly just a link: saved X (Twitter) posts and links to other sites that you meant to read later.

1. **Scan.** Thresh reads your notes and finds the ones that are primarily a link (a link and about 100 characters or less of your own text). Duplicates of the same link are grouped.
2. **Enrich.** For X posts it fetches the post text so it can be categorized. For other sites it uses only the note's own title and domain, and never contacts those sites.
3. **Categorize.** Claude sorts the links into 5 to 8 topic categories, plus a bucket for "couldn't get additional information".
4. **Review.** Thresh writes an editable markdown file, one table per category. Every category starts as `default: keep`. You set an action (`matter`, `delete` or `keep`) on a whole category or on single rows.
5. **Approve.** Thresh shows a summary of exactly what would happen and an approval code. Nothing changes until you approve that code, and editing the file afterwards invalidates it.
6. **Apply.** `matter` rows are saved to your [Matter](https://getmatter.com) reading queue, and the note is deleted only after Matter confirms it extracted the article. `delete` rows go straight to Recently Deleted. Failures leave the note alone.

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
- The [apple-notes-mcp](https://github.com/sweetrb/apple-notes-mcp) server, pinned in [.mcp.json](.mcp.json). Thresh needs only Automation access to Notes. Full Disk Access is not required; it would only make scans faster.
- A [Matter](https://getmatter.com) Pro account and API token, for the `matter` action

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
