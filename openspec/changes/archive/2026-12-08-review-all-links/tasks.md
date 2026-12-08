## 1. Link extraction

- [x] 1.1 Take URLs from anchor targets, ignoring anchor text, in `src/links.mjs`; test with the `&ampstate` case, a bare URL, and a note with two links

## 2. Review file and apply

- [x] 2.1 Carry all URLs into plan items and show them with a `links:N` flag in `src/review.mjs`; test single, multiple and duplicate-group rows
- [x] 2.2 Include all URLs in the approval code and show the number of multi-link rows with actions in the summary; test
- [x] 2.3 Save every URL for `matter` and delete only when all complete; record each URL and item in the manifest; test partial failure and retry

## 3. Refresh

- [x] 3.1 Add `src/refresh.mjs`: back up, re-read planned notes, update url and flags cells, report changed pending and finished lines; test that actions, defaults and statuses are unchanged and that edited or unreadable notes keep their planned hash
- [x] 3.2 Run it on the real review file (owner has saved and closed it); verify actions and `done` marks match the backup, and give the owner the report

## 4. Verify and document

- [x] 4.1 Dry run only: confirm the pending rows show all links and n184 shows the `state=` URL
- [x] 4.2 Update the README description of the review file
