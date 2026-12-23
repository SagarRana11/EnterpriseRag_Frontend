# Spec: Upload page with per-check report

Feature code: WEBUPLOAD
Status: Approved
Approved by: sagar rana Approved on: 2026-12-09 (D-0065)
Related ADRs: -

## Objective

Admins upload supported files from the browser and see exactly which ingestion check found an issue (malware, parsing, prompt injection, PII), read-only. Design: [upload check report design](../../../../backend/docs/superpowers/specs/2026-12-09-upload-check-report-design.md). Backend contract: RAG_PROJ spec 003 FR-ING-17.

## Problem

Uploading and seeing why a document was rejected, quarantined or redacted needs curl or Swagger today.

## Scope

Admin-only `/upload` page in the sidebar; proxy `POST /api/documents` (multipart) and `GET /api/documents/{id}`.

## Non-scope

Actions on findings (quarantine decision, delete, retry, download), new versions of existing documents, persistent upload history. Backend changes beyond FR-ING-17.

## Functional requirements

- FR-WEBUPLOAD-01: `POST /api/documents` streams the multipart body to the backend with only the `Authorization` header; `GET /api/documents/{id}` proxies document detail; 401 without a token; status and body relayed (spec 005 pattern).
- FR-WEBUPLOAD-02: `/upload` requires a session; non-Admins see "Admins only" and no controls.
- FR-WEBUPLOAD-03: Drop zone and file picker accept multiple files (PDF, DOCX, PPTX, XLSX, CSV, HTML, MD, TXT); each file uploads separately. Client pre-check on extension and size (50 MB) shows an instant error; the backend stays authoritative and its 4xx message is shown as is.
- FR-WEBUPLOAD-04: Each file gets a card: name, size, overall state, and after a 202 a four-row checklist (Malware scan, Parsing, Prompt injection, PII) from `latest_version.checks`, each with icon, result and detail.
- FR-WEBUPLOAD-05: The card polls `GET /api/documents/{id}` every 3 s until no check is `pending`, or 10 min, then shows "Still processing; check later".
- FR-WEBUPLOAD-06: Cards live for the page session only.
- FR-WEBUPLOAD-07 (D-0066): when the parsing check passed, the card offers "View parsed output": it fetches `GET /api/documents/{id}/versions/{vid}/parsed` (proxy with UUID guard, backend FR-ING-18) and shows page and element counts, each element (kind, page, section path, redacted text) and a raw JSON toggle.

## Business rules

- BR-WEBUPLOAD-01: Tokens as in spec 004 (in memory, `authFetch` only).
- BR-WEBUPLOAD-02: The page shows only what the backend reports; it never infers check results.

## Acceptance criteria

- AC-WEBUPLOAD-01: Proxy routes forward Authorization, stream the upload, return 401 without a token.
- AC-WEBUPLOAD-02: Disallowed extension or > 50 MB shows an error without a request; a backend 4xx message is shown.
- AC-WEBUPLOAD-03: After 202, the card shows each check's result and detail from the backend, updates while pending, and stops polling when done.
- AC-WEBUPLOAD-04: Non-Admin sees no controls.
- AC-WEBUPLOAD-05: A parsed upload shows its redacted elements and raw JSON; no button when parsing did not pass.

## Amendments

### 2026-12-12: earlier uploads (D-0068)

- FR-WEBUPLOAD-08: when `/upload` opens, it loads `GET /api/documents` and shows a card per document (latest version: filename, size, checks, "View parsed output"), newest first, below any upload already started; cards whose checks are still pending keep polling (FR-WEBUPLOAD-05). Supersedes the "page session only" part of FR-WEBUPLOAD-06 for uploaded documents.
- FR-WEBUPLOAD-09 (owner instruction 2026-12-24): each stored document has a Delete button for people who may manage it (Super Admin, or Dept Admin of all its departments). A dialog confirms, then `DELETE /api/documents/{id}` (proxy with UUID guard, backend BR-ING-04, soft delete) removes the card; an error keeps it and says why.
- AC-WEBUPLOAD-06: earlier uploads appear newest first after a reload; only pending ones are polled.

## Status

Approved (D-0065)
