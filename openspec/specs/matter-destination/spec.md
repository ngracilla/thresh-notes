# matter-destination Specification

## Purpose

Defines how Thresh saves URLs to the owner's Matter queue and decides, from Matter's own confirmation, when it is safe to remove the source note.

## Requirements

### Requirement: Save to the queue within rate limits
Thresh SHALL save each approved URL to the owner's Matter account with status `queue`, staying within Matter's save limit (10 per minute) and waiting the stated `Retry-After` time on a rate-limit response.

#### Scenario: Large batch
- **WHEN** 70 URLs are approved
- **THEN** saves are paced to stay within the limit and the run takes several minutes without errors

#### Scenario: URL already in Matter
- **WHEN** a URL is already in the owner's library
- **THEN** the existing item is treated as saved and no duplicate is created

### Requirement: Confirmed before delete
Thresh SHALL remove the source note only after Matter reports extraction `completed` for every URL on its line. A `failed` result, or no completion within a few minutes, SHALL leave the note in Notes and mark the line `failed` with the reason.

#### Scenario: Extraction completes
- **WHEN** Matter returns `completed` for a saved URL
- **THEN** the note is deleted (to Recently Deleted) and the line is marked `done`

#### Scenario: Extraction fails or stalls
- **WHEN** Matter returns `failed` or stays `processing` past the wait limit
- **THEN** the note is not deleted and the line is marked `failed`

#### Scenario: One of several links fails
- **WHEN** a line has two links and only one reaches `completed`
- **THEN** the note is not deleted and the line is marked `failed`, naming the link that failed

### Requirement: Token handling
The Matter API token SHALL be read from a gitignored local file or the environment, and SHALL NOT be printed, logged, written to the review file or committed.

#### Scenario: Missing or invalid token
- **WHEN** the token is missing or Matter rejects it
- **THEN** Thresh stops before any save and says how to fix it, without showing the token

### Requirement: Sent data is limited to URLs
Thresh SHALL send Matter only the link URL, not note text or other note content.

#### Scenario: Note with the owner's own words
- **WHEN** a `matter` note contains the owner's text
- **THEN** only its URL is sent to Matter
