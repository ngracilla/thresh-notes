## 1. Detection and normalization

- [x] 1.1 Build the finder (any note with a link and at most about 100 characters of own text, plus the X title and domain signals), recover URLs, canonicalize and group by URL; verify it reproduces the spike's counts (196 link-primary notes: 70 X and 126 other) within the notes it can enumerate, and groups duplicates
- [x] 1.2 Handle the edge cases (link with more own text excluded, notes with no recoverable URL as ambiguous candidates, the folder that cannot be listed) and verify the excluded 43 link-plus-text notes and any candidates are shown with evidence rather than silently included or dropped

## 2. Enrichment and categorization

- [x] 2.1 Fetch oEmbed text for each X canonical URL (strip `t.co` and `pic.twitter.com`), take title, link-card name and domain for other sites with no requests to them, and verify unusable results land in "couldn't get additional information" with a reason
- [x] 2.2 Propose 5 to 8 categories from the text, titles, author, domain and folder, and verify every group is assigned exactly one category

## 3. Review file

- [x] 3.1 Write the review file and gitignored sidecar `plan.json`; verify both paths are ignored by git and the file shows section defaults and per-line fields, including last-modified date
- [x] 3.2 Parse the edited file with the resolution rules (own action, then section default, then keep); verify with tests covering moved lines, unknown words, and own-words notes never inheriting delete

## 4. Matter destination

- [x] 4.1 Add token loading from the gitignored `.env`; verify `GET /me` succeeds and the token never appears in output
- [x] 4.2 Implement the paced save with polling and `Retry-After` handling; verify with a small batch that `completed` items are recognized and a stalled or failed item is reported without a delete (verified: `completed` against the real API on one already-saved URL, no new item; stall, failure, 429 and pacing paths covered by fake-server tests only, since Matter cannot be made to fail on demand; the delete guard is verified in 5.2)

## 5. Apply and recovery

- [x] 5.1 Implement gate 1 (counts summary and approval) and verify that declining makes no writes
- [x] 5.2 Implement hash-guarded delete after Matter confirmation and for explicit `delete` lines; verify with a disposable test note, including a stale-hash conflict (verified live: a note edited after its hash was recorded was kept as a conflict; the unchanged note went to Recently Deleted; the server refuses to delete a note already in Recently Deleted)
- [x] 5.3 Stamp lines `done` or `failed` and write the decision manifest; verify a rerun skips finished lines and the manifest lists note IDs for restore

## 6. End-to-end

- [x] 6.1 Run on the real library with a small subset first and verify counts reconcile (verified on the first real batch of 5 rows: 2 `matter` and 3 `delete` applied plus 191 kept equals the 196 rows in the file, and 5 notes deleted plus 193 untouched equals the 198 notes; the manifest, stamps, Notes counts and the two Matter items all agree). Working through the remaining rows is ongoing use by the owner, in batches, and is outside this change
- [x] 6.2 Record outcomes and update backlog.md (Obsidian export deferred, report defects found)
