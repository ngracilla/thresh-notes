## Why

The `x-bookmark-consolidation` change assumes the notes to consolidate are X bookmarks. The owner expects many notes are links to other resources, and the library also holds other kinds of notes (old lists, work-meeting notes, and so on) whose share is unknown. Before widening that change, or planning other cleanup use cases (categorize, export, delete old notes), we need a measured map of what the 806 live notes actually are.

## What Changes

- Run a read-only survey of the live library and let the content architecture emerge from the data: measure features of every note, look for natural groupings, and propose a taxonomy only after seeing them. The taxonomy is an output of the spike, not an input. Groups the owner expects (X bookmarks, links to other resources, old lists, work-meeting notes) are hypotheses to test, not a fixed list, and the data may show others or merge these.
- Measure the features that could separate groups (own-text length after removing URLs, number of links, checklist structure, title patterns, age, folder) and, for link-heavy notes, where a sensible "primarily a link" threshold sits.
- Produce `findings.md` with counts, domain and folder distributions, duplicates and a recommendation: widen `x-bookmark-consolidation` to all link notes, add a sibling change, or leave as is. Also record which other taxonomy groups are worth their own use case.
- No changes to Notes, no Matter calls and no web fetches. Findings contain counts and category labels only, no note titles, content or URLs, because the repository is public.

## Capabilities

### New Capabilities

None. This is a measurement spike; any requirement it affects is raised in findings and handled by `x-bookmark-consolidation` or a later change.

### Modified Capabilities

None.

## Impact

- New `findings.md` in this change folder, plus local scratch files outside the repository.
- Reads note bodies locally (as the previous spike did) to compute features; bodies are not printed into findings.
- May need Full Disk Access for fast queries, which is asked about separately before any grant.
