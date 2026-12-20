# Spec: Department access in the frontend

Feature code: WEBACC
Status: Implemented
Approved by: sagar rana Approved on: 2026-12-20 (D-0136)
Related ADRs: -

## Objective

Bring the frontend in line with backend spec 013 (department access, D-0126, D-0128, D-0130): fix upload and Drive flows that now require departments, and add department-aware permissions, selection and administration. Source: bridge report `Rag/bridge/reports/2026-12-20-a80ad0e..e062f12.md`.

## Scope

Proxies and UI for `/access/me`, departments, memberships, document access tags, department selection in search/chat, restricted citations.

## Functional requirements

- FR-WEBACC-01: Upload sends `departments` (1..20) and `classification` (backend FR-ACC-08, ingestion/api.py POST /documents).
- FR-WEBACC-02: Drive add-folder and import send `department_ids` and `classification` (backend FR-ACC-08, GdriveFolderIn/GdriveImportIn).
- FR-WEBACC-03: Load `GET /access/me` into a CASL ability (`@casl/ability` dependency approved, D-0133); non-admin users with department roles see upload and documents pages per ability; UI gates use it instead of `role === "admin"` (backend FR-ACC-21, D-0128).
- FR-WEBACC-04: Search and chat let the user choose departments; multi-select with an "All" toggle; Super Admin defaults to All (`departments: "all"`) (backend FR-ACC-05, FR-ACC-12, D-0130, D-0133).
- FR-WEBACC-05: Department admin: list, create, rename, archive, purge with confirm token (backend FR-ACC-02/10/16, access/api.py).
- FR-WEBACC-06: Membership management for Dept Admin / Super Admin (backend FR-ACC-03/19). User picker uses a new backend user-list endpoint (D-0133; backend task needed, not yet specified).
- FR-WEBACC-07: Show document departments/classification; edit via `PATCH /documents/{id}/access`, retry on 503 (backend FR-ACC-15).
- FR-WEBACC-08: Render `restricted` citations without title/text (backend FR-ACC-13).
- FR-WEBACC-09: Label degraded stage `department` (backend retrieval/schemas.py Stage).

## Acceptance criteria

- AC-WEBACC-01: Upload with selected departments returns 202; without permission shows "Forbidden" message.
- AC-WEBACC-02: Drive folder add and import succeed with tags.
- AC-WEBACC-03: A contributor sees upload only for own departments; a viewer does not see upload.
- AC-WEBACC-04: Super Admin selecting "All" sends `departments: "all"`.

## Out of scope

Backend changes; agent memory leakage (backend debt); legacy chunk migration UI; Super Admin read-only conversation view (backend FR-ACC-14), deferred to a later spec (D-0133).
