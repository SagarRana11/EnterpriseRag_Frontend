# Spec: Clearer risk review

Feature code: WEBRRV
Status: Approved
Approved by: sagar rana (D-0186)
Related ADRs: -

## Objective

Make the risk row on `/upload` readable: the button must not look like a status, a manager can clear a false alarm, and "not everything was checked" does not read as "something was found". Extends spec 011-document-risk; replaces the texts of FR-WEBRISK-02 and FR-WEBRISK-03. Source: owner, 2026-12-27, who read the "Quarantine" button on an indexed document as its status.

## Backend contract

Planned in backend spec 021-risk-review (Approved, backend D-0185):

- `POST /documents/{document_id}/versions/{version_id}/mark-safe`, no body, returns `VersionOut`; 409 unless the version is awaiting review. Same permission as `quarantine`.
- `VersionOut` adds `injection_incomplete` (boolean) and `injection_reviewed_at` (time or null).
- The check report can return the new state `incomplete`.

## Functional requirements

- FR-WEBRRV-01: The button "Quarantine" becomes "Remove from search". The dialog title becomes "Remove this document from search?" and its text says that the document moves to quarantine. The route it calls does not change.
- FR-WEBRRV-02: Managers get "Mark as safe" next to it. The dialog says that the warning goes away, that the document stays in search, and that the reviewer is recorded.
- FR-WEBRRV-03: A proxy for `mark-safe` with UUID guards; 401 without a token; status and message relayed.
- FR-WEBRRV-04: A version awaiting review shows "Not fully checked" when `injection_incomplete` is true, with the text "Some sections were not checked for hidden instructions." Otherwise it shows "Suspicious" with the backend's reason, as today.
- FR-WEBRRV-05: A version with `injection_reviewed_at` is not awaiting review, so the row disappears.
- FR-WEBRRV-06: The check list shows the state `incomplete` as "not fully checked" with the warning icon. A state it does not know is shown as plain text and breaks nothing.
- FR-WEBRRV-07: Missing new fields (older backend) count as false and null, so this can be released before the backend.

## Business rules

- BR-WEBRRV-01: "Quarantined" stays the word for the status, with Approve and Reject as today. Only the action on a document that is in search is renamed.
- BR-WEBRRV-02: Buttons start with a verb that says what happens to the document.

## Acceptance criteria

- AC-WEBRRV-01: A suspicious indexed document shows "Remove from search" and "Mark as safe", and the word "Quarantine" is on no button of its row.
- AC-WEBRRV-02: After "Mark as safe" is confirmed, the row is gone and the check reads "passed".
- AC-WEBRRV-03: An incomplete version shows "Not fully checked" and never "issue found" or "judge cap reached".
- AC-WEBRRV-04: Someone who is not a manager sees the status but no buttons.
- AC-WEBRRV-05: A 409 shows a message and the current state, as in FR-WEBRISK-05.
- AC-WEBRRV-06: With a backend that lacks the new fields, the page works as today apart from the renamed button; "Mark as safe" is hidden.

## Out of scope

- Which sections were flagged; the page has no such data.
- `/drive` (D-0178) and marking several documents at once.

## Open questions

1. Button text: "Remove from search" or "Move to quarantine"? Decided (D-0186): "Remove from search"; it says the effect without jargon.
2. Show "Marked safe" with a date after a review, or nothing? Agent decision (D-0186): nothing in the row; the check list has the detail.
