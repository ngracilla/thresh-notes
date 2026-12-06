# Backlog

Ideas deliberately deferred from the first iteration (Claude Code as host, Apple Notes via MCP, Obsidian as the PKM).

- **Package as a Claude Code plugin.** Ship the Thresh commands, rubric, and MCP config so others can install it.
- **Other hosts.** A standalone CLI or other MCP clients, instead of requiring Claude Code.
- **Notes server alternatives.** A fallback if the chosen Apple Notes MCP server (currently sweetrb/apple-notes-mcp v2.15.1) has gaps or becomes unmaintained.

## From the notes-mcp spike

- **Topic enrichment for X bookmarks.** Most bookmark notes have no topic text and no tool exposes the card headline. Fetching post text (X's oEmbed endpoint or a third-party mirror) would enable real topic grouping. Needs a privacy decision (bookmarked URLs go to an external service) and a check that the endpoint still works.
- **Coarser topic signals.** Group by author handle, or use the existing folder (one folder holds 17 X notes) as a weak topic hint.
- **Report upstream defects to the server's maintainers.** (1) Folder export without Full Disk Access returns a success-shaped empty receipt and leaves a 0-byte file. (2) `list-recent-notes` stalls on any result that includes one particular folder.
- **Re-evaluate a newer server version.** The pin is 2.15.1; the registry has 2.16.x.
- **Bulk "delete old notes" use case.** Needs a full inventory with modified dates; the verified route uses Full Disk Access (grant, run, revoke). Design the age rule and a review step first.
- **Optional permission broker.** The server can hold FDA in a dedicated signed app instead of VS Code. Its own docs say it trusts every process running as the user, so weigh it against the grant, run, revoke cycle.
