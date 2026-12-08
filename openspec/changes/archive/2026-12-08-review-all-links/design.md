## Context

`classifyNote` keeps all canonical URLs per note in `groups.json`, but `buildReview` carries only the group's key URL into `plan.json`, and the executor saves only that one. `extractUrls` takes the server's `links` list plus URLs in the stripped text; for the affected note `links` was empty, so the anchor's visible text won over its `href`.

## Goals / Non-Goals

**Goals:** nothing is deleted with a link the owner was not shown; the owner's edits survive.
**Non-goals:** choosing actions per link, re-categorizing, rescanning the library.

## Decisions

- **Parse anchors.** Take each `<a href>` (entities decoded) and remove the anchor, text included, before searching the remaining text for bare URLs. The server's `links` list stays as an extra source.
- **One row per group, as now.** A plan item gains `urls` (primary first, union over the group's notes); `url` stays as the grouping key. The url cell joins them with `<br>`, and the flags cell adds `links:N`. Splitting into one row per link was rejected: a note can only be deleted whole.
- **`matter` saves all links.** Saving only the first would lose the rest. Rows are saved link by link; delete happens only if all complete. A retry is safe because Matter returns the existing item for a saved URL.
- **Approval code covers all URLs**, so a changed link list invalidates an old code.
- **Refresh in place, not rebuild.** `src/refresh.mjs` re-reads only the notes in `plan.json`, then rewrites just the url and flags cells of matching refs. It backs up `review.md` and `plan.json` first. Rebuilding would renumber refs and drop edits.
- **Deleted notes.** Finished lines are read from Recently Deleted by ID. If that fails, fall back to the URL list cached in `groups.json`.

## Risks / Trade-offs

- A second link that Matter cannot extract (a home page, a search page) keeps the whole note → the failure names the link; the owner can choose `delete` or `keep`.
- A file open with unsaved edits could overwrite the refresh → tell the owner to save and close it first.
- The cached `urls` may include the garbled text form → refresh re-reads content rather than trusting the cache.
