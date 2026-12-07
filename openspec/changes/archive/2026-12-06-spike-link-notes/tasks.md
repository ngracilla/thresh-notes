## 1. Setup

- [x] 1.1 Create findings.md with a rule header (counts, ranges and group labels only; no titles, content or URLs) and a list of the owner's example groups marked as hypotheses, not categories; verify the file exists and the header is present
- [x] 1.2 Set a time ceiling for the full read pass (proposed 10 minutes) and record the live note count from `get-notes-stats`; verify both are in findings.md
- [x] 1.3 Build a local scratch script (outside the repository) that lists notes per folder and reads each note once, writing features to a scratch file; verify it runs on 5 notes and prints no note text

## 2. Survey

- [x] 2.1 Run the read pass over all live notes in resumable batches; verify the scratch file has one row per note and the row count equals the live count (less any locked notes, which are counted separately)
- [x] 2.2 Compute the distribution of own-text length after removing URLs and card text, and the link count and domain class per note; record percentiles and the point where a threshold separates "primarily a link" from the rest
- [x] 2.3 Find natural groupings in the features (distributions and clusters), propose a draft taxonomy with provisional names, assign each note to exactly one group including an "unclear" group, and record counts; verify counts sum to the total
- [x] 2.4 For link notes, record domain-class and folder distributions, duplicate canonical URLs, and how many look categorizable from the title or card name alone
- [x] 2.5 Compare against the earlier X detectors and the 159 `has:url` notes; record overlap and any link notes the earlier detectors missed

## 3. Validate

- [x] 3.1 Read a small sample (about 5 per draft group, plus the unclear group) to name each group and judge whether it is coherent; record coherence per group and verify the sample is not copied into findings
- [x] 3.2 Split, merge or redefine groups that are mixed, rerun 2.3, and record the final taxonomy and counts; note which of the owner's example groups the data supports, merges or does not show

## 4. Conclusion

- [x] 4.1 Write findings.md recommendations: widen `x-bookmark-consolidation`, add a sibling change, or leave as is; propose the "primarily a link" threshold; rank the discovered groups by cleanup value
- [x] 4.2 Confirm no notes were changed and `git status` shows no note content in tracked or staged files; update backlog.md with the ranked follow-up use cases
