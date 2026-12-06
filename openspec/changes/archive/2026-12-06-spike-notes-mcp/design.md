## Context

See proposal.md. The candidate is `sweetrb/apple-notes-mcp` pinned at v2.15.1, run via npx as a project-scoped MCP server. It is unverified against a real library. The machine is macOS; access works through Automation to Notes, with optional Full Disk Access (FDA) for faster or deeper reads.

The server's FDA doc lists folder export, attachment paths and exports, `query-notes` and `list-recent-notes` as FDA-gated. Expect the Automation-only phase to fail on some of these. That is a finding, not a spike failure.

The first use case Thresh must serve is X bookmark consolidation in a library of 805 notes:

```
 find X notes -> user confirms the set -> Claude proposes 5-8 topics
   -> user adjusts -> one index.md in the vault -> verify -> delete originals
```

Two note formats have been seen so far:

- **Card note:** a link-preview card with a headline (the topic signal), the author, an engagement line and x.com. The headline and URL appear to be attachment data, not body text.
- **Link-text note:** only an author line and an engagement line, each a hyperlink with the URL as its target. There is no card and no headline. Plain-text view strips the URL and repeats the two lines.

In both, the note title is the author plus a like count, which is useless for grouping. Whether the server exposes the URL and card data is the key unknown. Many notes may have no topic signal beyond the author handle.

Detection cannot rely on the domain, because link-text notes contain no visible `x.com`. The text signature (`Name (@handle)` plus `N likes · N replies`) is the primary detector, confirmed by the URL in the HTML. The spike also measures the proportion of card notes, link-text notes and other notes.

**Possible later enrichment (not in this change):** to get real topics for notes with no headline, Thresh could fetch the post text from X's oEmbed endpoint or a third-party mirror. That sends bookmarked URLs to an external service and needs an explicit privacy decision first. It is also not verified that oEmbed still works. With 805 notes, the Automation-only path may be fast enough, so FDA may turn out to be unnecessary.

## Goals / Non-Goals

**Goals:**
- Produce evidence for each requirement in specs/notes-source and a go/no-go.
- Keep the trial reversible: revoke FDA afterwards, one disposable note only.
- Keep real note content out of git.

**Non-Goals:**
- No categorization, vault export design or bulk deletion.

## Decisions

- **Project-scoped `.mcp.json` with an exact version pin** (not `@latest`). Alternative: user-scope config. Rejected so the spike is reproducible and removable with the repo.
- **Trial order: Automation-only first, then FDA.** Shows what works at minimum privilege and what FDA actually buys. Alternative: grant FDA up front, which hides the permission cost. Confirm FDA is off for the host app before the first phase, otherwise the baseline is invalid.
- **Spike process rules live here, not in the spec.** The spec holds only the server contract. These rules govern how the spike is run:
  - The trial creates, modifies and deletes no note except one disposable test note.
  - Timings are recorded at the real library size, once per permission configuration.
  - The spike ends with a recorded go/no-go.
- **Go/no-go criteria.**
  - Must pass for go: metadata inventory with dates and locked flag; locked notes skippable; single-note Markdown export; recoverable delete; a full inventory within the time ceiling; finding X notes by text signature; and recovering the link URL from both a card note and a link-text note.
  - URL recovery is the make-or-break item for the X use case. If it fails at both permission levels and in every output format, the result is no-go for this server, or a documented workaround (re-save as plain URL text, or group by author handle only).
  - Card title extraction is nice to have: it improves topic quality but the index is still useful without it.
  - Nice to have: folder export, attachment export and resumable paging. If any of these need FDA, that is acceptable as long as the grant, run, revoke cycle is workable.
  - The time ceiling is set after the real library size is recorded and before timings are taken, then written in findings.md.
  - A failure of a must-pass item means no-go, and the fallback is recorded.
- **Index entry fields for X bookmarks** (for the later change, recorded here so the spike tests the right data): URL (mandatory), card title as the summary, author handle, and saved date from the note's created date. Like and reply counts are excluded: they are a stale snapshot. A count check (N notes in, N index entries out, every URL present) must pass before any delete. Notes with extra content (screenshots, comments, other text) are surfaced for a user decision, not deleted automatically.
- **Findings in `openspec/changes/spike-notes-mcp/findings.md`**, with raw timings and per-requirement pass/fail. It records counts, timings and pass/fail only: no note titles, folder names or body text. Kept out of the specs, which stay the contract.
- **Exports go to a gitignored directory** (`exports/`, added to `.gitignore` before the first export). `.claude/settings.local.json` is also gitignored.
- **Deny rules for sensitive `~/Library` paths** in `.claude/settings.json` while FDA is granted, to limit what the agent can read directly. They do not restrict the server process itself.
- **Writes limited to one disposable test note** created for the delete/recover check.

## Risks / Trade-offs

- [Third-party package runs with Notes access] → Pin the version, skim the source and tool list before first run.
- [FDA is a broad grant] → Time-box it, add deny rules, revoke after the spike, relaunch the host app, and confirm.
- [Real notes content enters the transcript] → Inventory metadata only; export only a few chosen notes.
- [Real notes content committed to git] → Gitignored exports directory; findings.md holds no titles or content; review `git status` before any commit.
- [Locked notes or large attachments behave oddly] → Include at least one of each in the sample if available.
- [Baseline contaminated by an existing FDA grant] → Verify FDA is off before the Automation-only phase.
