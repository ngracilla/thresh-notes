## MODIFIED Requirements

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
