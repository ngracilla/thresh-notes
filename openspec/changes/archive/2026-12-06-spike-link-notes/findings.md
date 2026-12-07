# Findings: spike-link-notes

**Rules for this file:** counts, ranges, percentages and group labels only. No note titles, note content or URLs, and no folder names (folders are shown by size rank, F1 = largest). The repository is public.

## Setup

- Date: 2026-12-06
- Server: apple-notes-mcp 2.15.1, Automation only (no Full Disk Access)
- Library at start: 815 notes reported by `get-notes-stats`, of which 9 are in Recently Deleted, so **806 live notes** in 11 folders (F1 = 566 notes; the rest are 75, 46, 29, 25, 23, 22, 11, 4, 4, 1)
- Time ceiling for the full read pass: **10 minutes** (expected about 5 to 6 at roughly 0.4 s per note)

## Hypotheses (not categories)

These are the owner's expected groups. Each is tested against the data; none is assumed to exist, and the data may split, merge or add groups.

- H1: X bookmark notes
- H2: links to other resources
- H3: old lists
- H4: notes taken at a work meeting
- H5: others the owner could not name in advance

## Run

- Tools used (all read-only): `get-notes-stats`, `list-notes` (per folder), `search-notes`, `get-note-content`, `get-note-by-id`. No note was created, changed, moved or deleted.
- Full read pass: **17.4 minutes** with two parallel shards (about 0.7 notes/s), against the 10-minute ceiling. **Ceiling exceeded.** A single pass would be longer; the shards slow each other because Notes serves requests one at a time. A repeat run of this survey should expect 15 to 20 minutes, or use Full Disk Access.
- Coverage: **798 of 806** live notes. `list-notes` and a folder-limited `search-notes` both stall on one 22-note folder (F7, the same folder that stalled `list-recent-notes` in the earlier spike). 14 of its notes were recovered through library-wide title and body searches; **8 notes are not covered**.
- Of the 798 rows, 9 are unreadable (empty reads), 0 are locked, 33 were truncated by the server (long notes; features for those are lower bounds).

## Feature definitions

Computed locally per note, never printed: own-text length (visible text with URLs removed; link-card text is not separable, so card text counts as own text, which is why X card notes carry about 38 characters), link count and distinct hostnames, list item count and list share of lines, checklist markers (none found in any note), headings, tables, images, hashtags, title patterns (contains a handle, is "New Note", looks dated), created and modified dates, folder. A second pass stored only hashes of canonical URLs (for duplicates) and a third stored keyword-class hit counts (work, food, travel, book, fitness, garden, music, personal).

## Results

### Link notes (the original scope question)

- **239 notes (30%) contain a link.** Own-text length among them: 38 have none, 113 have 1-50 characters, 45 have 51-100, then it drops: 8 have 101-200, 11 have 201-500, 24 have more than 500. There is a clear break at about **100 characters**.
- **Primarily a link (own text 100 characters or less): 196 notes (24.6%).** Of these, **70 are X and 126 are other sites.** Other links outnumber X by almost 2 to 1.
- **43 notes** have a link plus substantial own text (median 642 characters); these are not consolidation candidates by default.
- Other-site links are a long tail: 244 distinct hostnames across all link notes, X is the only hostname with a large count (66 notes), the next is 9. 116 of the 126 other-site notes fall in a generic "web" class (video 3, social 4, code 2, docs 1). **Hostname cannot drive the categories; topic must.**
- Titles: 88 of the 126 other-site notes have a descriptive title of 3 or more words and 9 have a URL as title, so a title-only (local) topic signal exists for most. For X notes, 45 of 70 have a title of 3 or more words (the author line).
- Age: other-site link notes are old (91 of 126 last modified in 2023 or earlier; 77 in 2022 or earlier). X notes are recent (66 of 70 modified in 2024 or later).
- Duplicates: only 4 URLs appear on more than one note, involving 9 notes (2 X, 3 other-site in the primarily-link groups).
- Earlier X detectors against this survey: title handle 52, X domain 70, both 51, handle-only 1, domain-only 19. The domain detector is the better one; the title detector alone misses 19 X notes.

### Content architecture (draft taxonomy)

Form alone did not separate the library: length and list-structure groups each mixed topics (a chord sheet, a garden log, a bakery list and work notes were in one group). Work and meeting notes were spread across list, medium and long-text forms. The useful axes are **link-or-not**, then **topic where detectable**, then form. Counts (798 notes):

| Group | Notes | Share |
|---|---|---|
| Link-only: other sites | 126 | 15.8% |
| Link-only: X | 70 | 8.8% |
| Link plus own text | 43 | 5.4% |
| Topic-tagged: work or meeting | 37 | 4.6% |
| Topic-tagged: other (food, travel, books, fitness, garden, personal, music) | 84 | 10.5% |
| Untagged: short fragment (21-100 characters) | 129 | 16.2% |
| Untagged: near-empty (20 characters or less) | 57 | 7.1% |
| Untagged: list | 101 | 12.7% |
| Untagged: medium text | 119 | 14.9% |
| Untagged: long text (over 1000 characters) | 14 | 1.8% |
| Untagged: dated medium text | 9 | 1.1% |
| Unreadable | 9 | 1.1% |

- Coherence (sample of 5 to 6 per group, read and not copied here): link-only other sites 5 of 5 coherent; work or meeting group 6 of 6 coherent (1:1s, staff and cohort planning, proposals, class notes); form-based groups were mixed in topic by design. The untagged group is mixed (people lists, single names, images, saved photos, occasional work notes), so the keyword rules have high precision and low recall.
- **Location is not a topic label:** 566 of the 806 notes are in the default folder and it holds work, food, links and fragments together; the other 10 folders are topical (food, travel, books, language, fitness, AI, music, X).
- Age: 306 notes (38%) were last modified in 2022 or earlier.
- Near-empty plus short-fragment notes total **186 (23%)**: names, single facts, reminders. Many are probably stale, but some are reference facts, so deletion needs review.

### Hypotheses

- H1 X bookmarks: **supported**, 70 notes, recent, almost all link-only.
- H2 links to other resources: **supported and larger**, 126 link-only notes, old, long-tail domains.
- H3 old lists: **partly supported**: 101 untagged lists plus work lists, but whether they are "old" or "no longer needed" is not decidable from features (about a third modified in 2023 or earlier).
- H4 work-meeting notes: **supported but small and recent**: 37 notes detected with keyword rules, 27 of them modified in 2024 or later; recall is unknown and likely higher than 37.
- H5 others: the data adds a large **short-fragment** group (23% with near-empty), and topical groups that mostly live in dedicated folders.

## Recommendation

1. **Widen the link scope.** Rename or replace `x-bookmark-consolidation` with a change covering all primarily-link notes (196 notes, threshold 100 characters of own text). X-only would cover 36% of them. Keep X-specific handling (oEmbed text, handle detection) as an enrichment path and add a title-based path for other sites.
2. **Categorize by topic with the title as the first signal**, not hostname. Expect most of the other-site notes to be categorizable from the title; the rest go to the "couldn't get additional information" bucket.
3. **Treat age as a separate review dimension for other-site links:** most are old, so "delete" will likely be chosen more often there than for X notes.
4. **Do not build a topic classifier from form or keywords for the rest of the library yet.** The keyword approach found only 121 of 550 non-link notes.

### Ranked follow-up use cases

1. Short and near-empty fragments (186 notes): triage of stale facts, with review before delete.
2. Untagged lists and medium text (220 notes): needs a content-level read (LLM) to find topic, work or personal, and age.
3. Work and meeting notes (37 or more): move to a work record, or archive by age.
4. Topic notes in the default folder that belong in a topical folder (food, travel, books): file rather than delete.

### Open items

- Locked notes remain untested (none exist).
- The stalled folder blocks complete enumeration without Full Disk Access; 8 notes were not covered.
- Truncated reads (33) mean some long-note features are underestimates.
