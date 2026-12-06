## Why

Thresh is a Claude Code workflow that reads, exports, and deletes Apple Notes through an MCP server. Everything downstream (categorization, export format, prune safety) depends on what that server can actually do. The desk research favors `sweetrb/apple-notes-mcp` (pinned v2.15.1), but it is unverified against a real library. This spike confirms feasibility and the permission cost before we design around it.

## What Changes

- Register `apple-notes-mcp` pinned to v2.15.1 as a project-scoped MCP server for this repo.
- Run a time-boxed, mostly read-only trial against real notes and record the findings.
- Verify the capabilities Thresh depends on:
  - metadata inventory with `created`, `modified`, `folder`, `locked`, without reading bodies
  - paging through a large library, with a resumable cursor
  - locked notes are flagged and skippable
  - Markdown export of a note and of a folder, and attachment export
  - X bookmark notes can be found by their text signature (`(@handle)` plus `likes · replies`), since the URL may not be visible text
  - the link URL can be recovered from both an X card note and a link-text note, and the card title where present (the make-or-break check for the first use case, X bookmark consolidation)
  - delete moves to Recently Deleted and is recoverable
  - performance at the real library size, with and without Full Disk Access
- Document the permission model: which features need Automation, which need Full Disk Access (FDA), and whether a grant, run, revoke cycle is workable.
- Decide go or no-go on this server, and record the fallback if it fails.
- The only write the trial makes is a single disposable test note, used to verify delete and recovery.

## Capabilities

### New Capabilities
- `notes-source`: The contract Thresh requires from its Apple Notes MCP server (metadata, locked-note handling, export, attachments, recoverable delete) and the permissions it needs, as verified by the spike.

### Modified Capabilities
<!-- None: no existing specs. -->

## Impact

- New project config: `.mcp.json` (pinned server), possibly `.claude/settings.json` deny rules for sensitive `~/Library` paths.
- New dependency: `apple-notes-mcp@2.15.1` (third-party, fetched via npx), which needs Automation to Notes and optionally Full Disk Access.
- macOS privacy grants on the machine running Claude Code. Revoke FDA after the spike.
- Findings feed the later changes: categorization rubric, Obsidian export format, verified-prune workflow.
- Non-goals: no categorization, no vault export, no bulk deletion of real notes.
