## MODIFIED Requirements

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

## ADDED Requirements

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
