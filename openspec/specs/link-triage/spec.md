# link-triage Specification

## Purpose

Defines how Thresh finds notes that are primarily a link (saved X posts and links to other sites), categorizes them for owner review, and applies the owner's decisions to Apple Notes without losing anything unintentionally.

## Requirements

### Requirement: Find and normalize link-primary notes
Thresh SHALL find notes whose main content is a link: notes with at least one link and no more than about 100 characters of the owner's own text once URLs are removed. X notes SHALL also be recognized by title signature (`Name (@handle)`) and `x.com` or `twitter.com` links. Thresh SHALL recover every URL in a note, taking a hyperlink's target rather than its visible text, remove tracking parameters and `/photo/N` suffixes, and group notes by canonical URL.

#### Scenario: X card, link-text and bare-URL notes
- **WHEN** the library contains X card notes, link-text notes and notes titled "New Note" holding only an X URL
- **THEN** each yields a canonical post URL and appears once per post in the plan

#### Scenario: Note linking to another site
- **WHEN** a note holds a link to a non-X site and at most about 100 characters of other text
- **THEN** it is included, with its canonical URL, domain and title

#### Scenario: Duplicate notes for one URL
- **WHEN** two notes resolve to the same canonical URL
- **THEN** they appear as one group, flagged as duplicates in the review file

#### Scenario: Link with substantial own text
- **WHEN** a note has a link and more than about 100 characters of the owner's text
- **THEN** it is not in the plan by default and can be added only by the owner's explicit choice

#### Scenario: Ambiguous candidates
- **WHEN** a note looks like a link note but no URL can be recovered
- **THEN** it is shown as a candidate with its evidence, defaults to `keep`, and is never deleted without an explicit line action

#### Scenario: Visible text differs from the link target
- **WHEN** a hyperlink's visible text is a garbled or shortened form of its target
- **THEN** only the target URL is used

### Requirement: Enrichment with a visible fallback
Thresh SHALL assign each group a topic category from the best available local signal: for X posts, text fetched through X oEmbed; for other sites, the note title, link-card name and domain already in Notes. Thresh SHALL NOT fetch pages from other sites. Groups with no usable signal SHALL go to a category named "couldn't get additional information".

#### Scenario: X post text available
- **WHEN** oEmbed returns text for an X post
- **THEN** the line shows a short summary of that text and the post is assigned one of 5 to 8 topic categories

#### Scenario: Other-site link with a descriptive title
- **WHEN** a note to another site has a descriptive title
- **THEN** the title is the line summary and the note is categorized from it without any request to that site

#### Scenario: No usable signal
- **WHEN** oEmbed fails or returns only a bare link, or an other-site note has only a URL as title
- **THEN** the group is placed in "couldn't get additional information" with the reason shown

### Requirement: Editable review file
Thresh SHALL write a review file with one section per category. Each section SHALL declare a default action, which SHALL be `keep` when the file is generated, and each line SHALL show last-modified date, source (author or domain), summary, every URL in the line's notes and note ID, and MAY carry its own action of `matter`, `delete` or `keep`. An unrecognized, missing or ambiguous action SHALL mean `keep`.

#### Scenario: Nothing happens by default
- **WHEN** the review file is generated and not yet edited
- **THEN** every section's default is `keep`, and applying it saves and deletes nothing

#### Scenario: Owner works in batches
- **WHEN** the owner sets an action on one section or a few rows, applies, and later sets more
- **THEN** each apply acts only on rows with an action, and rows already `done` are skipped

#### Scenario: Line overrides section default
- **WHEN** a section's default is `matter` and one line is edited to `delete`
- **THEN** only that line is deleted and the others are saved to Matter

#### Scenario: Old links are visible
- **WHEN** the file is opened
- **THEN** each line shows its last-modified date so old links can be judged and overridden individually

#### Scenario: Notes with the owner's own words
- **WHEN** a note in the plan contains owner text beyond the link
- **THEN** it is flagged and does not inherit a destructive default; it needs its own explicit action

#### Scenario: File contains personal data
- **WHEN** the review file and its sidecar are written
- **THEN** they are in gitignored paths

#### Scenario: Note with several links
- **WHEN** a line's notes hold more than one distinct link
- **THEN** all of them are shown on the line, and the line is flagged with the number of links

### Requirement: Approval before changes
Thresh SHALL show counts per action (and for notes that would be deleted) and obtain the owner's approval before it saves or deletes anything.

#### Scenario: Owner declines
- **WHEN** the owner does not approve the summary
- **THEN** no Matter save and no Notes delete is performed

### Requirement: Safe, recoverable delete
Thresh SHALL delete a note only with its exact ID and a content hash read immediately before the delete, so that a note edited after the review is not deleted. Deletes SHALL move notes to Recently Deleted. Thresh SHALL keep a manifest of each decision (note ID, category, action, result) as an undo map.

#### Scenario: Note changed after review
- **WHEN** a note's content hash differs at delete time
- **THEN** the note is kept and the line is marked with the conflict

#### Scenario: Undo
- **WHEN** the owner wants to undo within the Recently Deleted window
- **THEN** the manifest identifies the notes to restore

### Requirement: Resumable and idempotent runs
Thresh SHALL mark each line `done` or `failed: <reason>` as it is applied, and a rerun SHALL skip `done` lines.

#### Scenario: Interrupted run
- **WHEN** a run stops midway and is started again
- **THEN** finished lines are not repeated and no note is deleted twice

### Requirement: Refresh an existing review
Thresh SHALL be able to update the links in an existing review file while keeping each line's ref, action and status and each section's default. It SHALL report the lines whose links changed, separating pending lines from finished ones. It SHALL NOT change Notes or Matter.

#### Scenario: Pending decision on a line that gains links
- **WHEN** a line with a pending `delete` or `matter` action gains links
- **THEN** the action is kept, the line is named in the report, and an approval code issued before the refresh no longer applies

#### Scenario: Finished line that had unshown links
- **WHEN** a `done` line's note held more links than were shown
- **THEN** the report lists them so the owner can restore the note

#### Scenario: Note edited or unreadable since the review
- **WHEN** a pending line's note has changed since the review or cannot be read
- **THEN** its planned content hash is not updated, the line is reported, and the delete guard still protects the note
