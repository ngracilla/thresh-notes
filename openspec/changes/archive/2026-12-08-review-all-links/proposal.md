## Why

A review row shows only the first link in a note, but `matter` and `delete` remove the whole note, so the other links are lost without the owner ever seeing them. This has already happened to two notes (recoverable from Recently Deleted). Thresh also reads a link's visible text rather than its target, so at least one URL is wrong.

## What Changes

- Every link in a note is listed on its review row.
- A link's URL comes from its real target; visible text is used only for URLs that are not hyperlinks.
- `matter` saves every link on the row, and the note is deleted only after all of them are confirmed.
- A refresh step updates the existing review file in place, keeping refs, actions, section defaults and `done` marks, and reports which rows gained or changed links, including finished ones.

Not included: re-categorizing, rescanning the whole library, or sending Matter the un-normalized URL.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `link-triage`: link targets, all links shown per row, refreshing an existing review.
- `matter-destination`: all links on a row are saved and confirmed before delete.

## Impact

`src/links.mjs`, `src/review.mjs`, `src/apply.mjs`, `src/execute.mjs`, a new `src/refresh.mjs`, tests, and the local `.thresh/` files. Refresh reads the notes in the plan (Automation permission only) and changes nothing in Notes or Matter.
