# Backlog

Ideas deliberately deferred from the first iteration (Claude Code as host, Apple Notes via MCP, Obsidian as the PKM).

- **Package as a Claude Code plugin.** Ship the Thresh commands, rubric, and MCP config so others can install it.
- **Other hosts.** A standalone CLI or other MCP clients, instead of requiring Claude Code.
- **Notes server alternatives.** A fallback if the chosen Apple Notes MCP server (currently sweetrb/apple-notes-mcp v2.15.1) has gaps or becomes unmaintained.

## From the notes-mcp spike

- **Topic enrichment for X bookmarks.** Most bookmark notes have no topic text and no tool exposes the card headline. Fetching post text (X's oEmbed endpoint or a third-party mirror) would enable real topic grouping. Needs a privacy decision (bookmarked URLs go to an external service) and a check that the endpoint still works.
- **Coarser topic signals.** Group by author handle, or use the existing folder (one folder holds 17 X notes) as a weak topic hint.
- **Report upstream defects to the server's maintainers.** (1) Folder export without Full Disk Access returns a success-shaped empty receipt and leaves a 0-byte file. (2) `list-recent-notes`, `list-notes` and a folder-limited `search-notes` all stall on one particular folder. (3) Editing a note (`update-note`, `append-to-note`) without Full Disk Access fails with a confusing error about native-object notes instead of saying the permission is missing.
- **Re-evaluate a newer server version.** The pin is 2.15.1; the registry has 2.16.x.
- **Bulk "delete old notes" use case.** Needs a full inventory with modified dates; the verified route uses Full Disk Access (grant, run, revoke). Design the age rule and a review step first.
- **Optional permission broker.** The server can hold FDA in a dedicated signed app instead of VS Code. Its own docs say it trusts every process running as the user, so weigh it against the grant, run, revoke cycle.

## From the link-notes spike

Ranked follow-up use cases (counts from the 798-note survey; see the spike's findings):

1. **Short and near-empty fragments (186 notes).** Triage of stale facts; review before delete.
2. **Untagged lists and medium text (about 220 notes).** Needs a content-level read to find topic, work or personal, and age.
3. **Work and meeting notes (37 or more detected).** Move to a work record or archive by age.
4. **Topic notes in the default folder that belong in a topical folder (food, travel, books).** File rather than delete.

Other items:

- **Obsidian or other PKM export.** Dropped for the link-consolidation use case (Matter replaces the index); still open for the other groups above.
- **Tag items in Matter with their category.** The Matter API supports tags; not needed for the first version.
- **Complete enumeration of the stalled folder.** One 22-note folder cannot be listed without Full Disk Access (8 notes were missed by the survey); related to the upstream stall defect above.

## From the link-consolidation change

- **Single packaged command.** The workflow is a set of `node src/...` scripts driven by Claude Code. A slash command (or plugin) should run scan, enrich, categorize, build the review file and apply, and guide the owner through the batches.
- **Second run and carry-over.** A new scan next month produces a new review file. Define how to merge it with rows already `done` or deliberately kept, so the owner does not review the same links again.
- **Scan speed.** A full scan takes about 10 minutes without Full Disk Access. Options: cache by note ID and re-read only notes that changed, or use Full Disk Access when the owner is willing to grant it.
- **Optional page-title fetching for other sites.** Better categories than the title alone, at the cost of contacting every bookmarked site. Left out by design.
- **Send the original URL to Matter.** Thresh sends a normalized URL (no `www.`, tracking parameters removed). It worked for the tested pages, but sending the original is safer for sites that do not redirect.
- **Coverage gap.** About 6 notes in the folder that cannot be listed are not scanned.
- **Tags in Matter.** Tag saved items with their category (already listed above as a Matter API option).
