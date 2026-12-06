# notes-source Specification

## Purpose

Defines the contract Thresh requires from its Apple Notes MCP server (metadata, locked-note handling, export, attachments, recoverable delete) and the macOS permission each capability needs.

## Requirements

### Requirement: Metadata inventory without bodies
The server SHALL list notes with `created`, `modified`, `folder` and `locked` for each note without returning note bodies.

#### Scenario: Inventory of the library
- **WHEN** Thresh requests an inventory of all notes
- **THEN** each entry includes created date, modified date, folder and locked flag, and no body content

### Requirement: Resumable paging
The server SHALL page through a large library such that an interrupted inventory can resume from a cursor or offset without restarting. The permission this requires (Automation or Full Disk Access) SHALL be known.

#### Scenario: Resume after interruption
- **WHEN** an inventory is stopped partway and restarted from the last cursor
- **THEN** it continues from that point with no notes skipped or duplicated

#### Scenario: Paging without Full Disk Access
- **WHEN** only Automation is granted
- **THEN** either paging works, or the server reports that it needs Full Disk Access, and the outcome is recorded

### Requirement: Find notes by content signature
The server SHALL find notes whose visible text matches a pattern, so Thresh can detect X bookmark notes by their text signature (a line `Name (@handle)` and a line `N likes · N replies`) without reading every note body. A domain search (`x.com`, `twitter.com`, `t.co`) is a cross-check only, because the URL may exist only as a link target and not as visible text.

#### Scenario: Find X bookmark notes by signature
- **WHEN** Thresh searches for notes with an `(@handle)` line and a `likes · replies` line
- **THEN** the matching notes are returned with their ids, and the permission this needs is recorded

#### Scenario: Domain search misses link-text notes
- **WHEN** a note's URL is only the target of a hyperlink on its text
- **THEN** a domain search may not return it, and the spike records the difference in match counts between the signature search and the domain search

### Requirement: Link URL and card data extraction
The server SHALL expose, for a bookmark note, the link target URL (from a text hyperlink or a link-preview card) and, where present, the card title and author or site name, so a note can be indexed without opening it in Notes.app.

#### Scenario: Extract from a link-text note
- **WHEN** a note whose text lines are hyperlinks (author line and engagement line, no card) is read as HTML
- **THEN** the link target URL is returned, and the note's created date is available as the saved date

#### Scenario: Extract from an X link card note
- **WHEN** a note whose content is an X link card (author line, engagement line and a card titled with the post headline) is read
- **THEN** the URL and the card title are returned as data, and the note's created date is available as the saved date

#### Scenario: Plain text loses the URL
- **WHEN** a note is read as plain text
- **THEN** the spike records whether the URL is absent, and which output format (HTML, Markdown) preserves it

#### Scenario: Link data not exposed
- **WHEN** the URL or card title cannot be retrieved without Full Disk Access
- **THEN** the server returns a clear error or marks the fields unavailable, and the outcome is recorded for both permission levels

### Requirement: Locked notes flagged and skippable
The server SHALL flag locked notes in the inventory, and Thresh SHALL be able to skip them without error.

#### Scenario: Locked note in library
- **WHEN** the inventory contains a locked note
- **THEN** it is marked locked and its body is not read or exported

### Requirement: Markdown export
The server SHALL export a single note and a whole folder as Markdown, and SHALL export attachments. Each export operation SHALL have a known permission requirement.

#### Scenario: Export a single note
- **WHEN** one note is exported
- **THEN** a Markdown file is produced, and any loss (such as checklist state without Full Disk Access) is recorded

#### Scenario: Export a note with an attachment
- **WHEN** a note containing an attachment is exported
- **THEN** a Markdown file is produced and the attachment is saved alongside it and referenced

#### Scenario: Export a folder
- **WHEN** a folder is exported
- **THEN** one Markdown file is produced per unlocked note in that folder

#### Scenario: Export requires more permission than granted
- **WHEN** an export operation needs Full Disk Access and only Automation is granted
- **THEN** the server returns a clear error instead of partial or empty output

### Requirement: Recoverable delete
Deleting a note SHALL move it to Recently Deleted so it can be restored.

#### Scenario: Delete and recover a test note
- **WHEN** a disposable test note is deleted
- **THEN** it appears in Recently Deleted and can be restored to its folder

### Requirement: Permission needs declared
Each capability Thresh relies on SHALL have a known permission requirement (Automation or Full Disk Access), so a grant, run, revoke cycle can be planned.

#### Scenario: Run with only Automation granted
- **WHEN** the server runs with only Automation granted and Full Disk Access confirmed off
- **THEN** each required capability is recorded as working, failing with a permission error, or degraded

#### Scenario: Revoke Full Disk Access
- **WHEN** Full Disk Access is revoked and the host app is relaunched
- **THEN** capabilities that needed it stop working with a permission error rather than silently returning less data
