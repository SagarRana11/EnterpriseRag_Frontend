# Spec: Document risk and quarantine actions

Feature code: WEBRISK
Status: Approved
Approved by: owner-delegated (D-0178)
Related ADRs: -

## Objective

Show the prompt-injection risk of a document and let its managers act on it. Backend spec 015 rates each version; a suspicious one stays searchable until a person quarantines it. Also finish the open item from the last sync: every upload-report action follows the access rules (D-0129). Source: bridge report `Rag/bridge/reports/2026-12-23-e062f12..3c9b81f.md`.

## Backend contract

- `VersionOut.injection_risk`: `"benign" | "suspicious" | "malicious" | null`, and `VersionOut.injection_reason`: string or null (`backend/backend/app/modules/ingestion/schemas.py:28`, FR-INJ-12).
- `POST /documents/{document_id}/versions/{version_id}/quarantine`, no body, returns `VersionOut`; 409 unless the version is `ready` and `suspicious` (`ingestion/api.py:351`, FR-INJ-11, D-0154).
- `POST /documents/{document_id}/versions/{version_id}/quarantine-decision`, body `{decision: "approve" | "reject"}`, returns `VersionOut`; 409 unless `quarantined` (`ingestion/api.py:331`, FR-ING-10). It existed before this sync and has no UI.
- `GET .../original` needs the same permission as the two actions (`ingestion/api.py:285`, D-0129).
- Permission for all three: Super Admin, or Dept Admin of every department of the document. 403 for a reader, 404 outside the caller's scope (`ingestion/api.py:145`).
- Quarantining the active version activates the newest other `ready` version, or removes the document from search when there is none (`ingestion/service.py`, `quarantine_suspicious`).

## Scope

`/upload` report cards and the original-document pane.

## Functional requirements

- FR-WEBRISK-01: Proxies for the `quarantine` and `quarantine-decision` routes with UUID guards; 401 without a token; status and message relayed.
- FR-WEBRISK-02: A version awaiting review shows a "Suspicious" status with its reason. It counts as awaiting review when `injection_risk` is `suspicious`, `status` is `ready` and `quarantine_reason` is null. After an approval `injection_risk` stays `suspicious`, so the field alone is not enough (`ingestion/checks.py:42`).
- FR-WEBRISK-03: Managers get "Quarantine" on a version awaiting review. A dialog says what will happen before it runs.
- FR-WEBRISK-04: Managers get "Approve" and "Reject" on a quarantined version. Without them a version quarantined here could not be released here. The reject dialog says the parsed output is deleted (`ingestion/service.py`, `decide_quarantine`).
- FR-WEBRISK-05: A 409 reloads the document and says that its state changed.
- FR-WEBRISK-06: The actions, the original-document pane and its download are gated with `canManageDocument` (`lib/access/ability.ts:79`), never with `role`. People who are not managers see the parsed view, and no request for the original is sent (D-0129).
- FR-WEBRISK-07: The check list names the `picture_description` check in plain words; today it prints the raw name (`components/upload/check-list.tsx:37`, backend FR-FIG-07).

## Business rules

- BR-WEBRISK-01: The backend decides. The page hides actions the rules forbid and still handles 403 and 404.
- BR-WEBRISK-02: Yellow is for evidence only; risk uses `ui.status` with the `warn` and `bad` tones and a word (design-system.md).

## Acceptance criteria

- AC-WEBRISK-01: Proxies forward Authorization, guard ids and relay 403, 404 and 409.
- AC-WEBRISK-02: A suspicious ready version shows the status and reason; a benign, unrated or already approved one does not.
- AC-WEBRISK-03: A manager quarantines a suspicious version after confirming, then can approve or reject it, and the card shows the new state.
- AC-WEBRISK-04: A contributor who is not a manager sees the status but no actions, and opening the parsed output sends no request for the original.
- AC-WEBRISK-05: A 409 shows a message and the current state.

## Out of scope

- A list of security events (`GET /admin/security-events`); no such page exists. See question 2.
- Risk of older versions: lists carry only `latest_version`.
- Retry and delete actions.

## Open questions

1. Spec 006 lists the quarantine decision as non-scope. Add approve and reject here (FR-WEBRISK-04), or offer only "Quarantine"? Decided (D-0178): all three, so nothing gets stuck in quarantine.
2. Is a security events page wanted (kinds `ingestion_injection`, `flag`, `quarantine` and the chat rails)? Decided (D-0178): not in this spec.
3. Actions on `/upload` only, or on `/drive` too? Dept Admins cannot open `/drive`. Decided (D-0178): `/upload` only; it lists Drive documents too.
