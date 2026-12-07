## Context

See proposal.md. The earlier spike (archived `spike-notes-mcp`) established how to read the library: per-folder listing is fast, `get-note-content` or `get-note-markdown` returns bodies with link targets at about 0.4 s per note, and `list-attachments` exposes link-card URLs. Unfiltered `list-notes` hangs, and `query-notes` and `list-recent-notes` need Full Disk Access. The live library is 806 notes.

## Goals / Non-Goals

**Goals:**
- A data-derived taxonomy: every live note in exactly one group, the groups discovered from the data rather than fixed beforehand, with a stated confidence.
- Evidence for the "primarily a link" threshold and for how many categories a link-note review would need.
- A recommendation on scope for `x-bookmark-consolidation` and a ranked list of other cleanup use cases the taxonomy suggests.

**Non-Goals:**
- Enriching or fetching any URL, and any Matter interaction.
- Moving, deleting or editing notes.
- Building the production finder (that is `x-bookmark-consolidation` work).

## Decisions

1. **Taxonomy emerges from the data.** No groups are fixed up front. A local script reads each note once and computes features (own-text length after removing URLs and card text, link count and domains, checklist markers, title and date patterns, folder, created and modified dates). Groupings are then found by inspecting feature distributions and clusters of notes that share features, and named afterward. The owner's expected groups (X bookmarks, other links, old lists, meeting notes) are hypotheses to check against the result, not categories to fill. Bodies are not printed. Alternative: fix a taxonomy first and sort into it; rejected because it would bias what the data shows.
2. **Sample to name and validate groups.** Once candidate groups exist, a small sample from each (about 5, chosen by feature) is read to name the group and check that it is coherent; the sample size and the share judged coherent are recorded. Rules are revised and the groups re-derived if a group is mixed. Samples are shown to the owner only if they ask.
3. **Counts-only findings.** Findings carry counts, ranges and domain names of the top few public sites only if the owner agrees, otherwise domain classes (news, video, social, code, docs, other). No titles, no URLs.
4. **Per-folder reads, no FDA by default.** Use per-folder listing and per-note reads. FDA is requested only if the timing ceiling is exceeded, and the owner is asked first.

## Risks / Trade-offs

- [Features may not separate some notes cleanly] → Record an "unclear" group and per-group coherence rather than forcing a label.
- [Reading 806 bodies takes about 5 to 6 minutes] → Run in the background in batches, resumable, with a time ceiling set before starting.
- [Bodies pass through the assistant session] → Features are computed in the script and only aggregates are printed; the same trust boundary as the previous spike.
- [Locked notes] → Previous spike found none; skip and count any that appear.

## Open Questions

- Whether naming popular public domains in findings is acceptable (default: classes only).
