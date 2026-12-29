# Spec: Google Drive admin page

Feature code: WEBDRIVE
Status: Approved
Approved by: sagar rana Approved on: 2026-12-09 (D-0059)
Related ADRs: -

The page itself is now `/documents`: see [spec 016](../016-documents-page/spec.md) (D-0209).

## Objective

Admins connect Google Drive, manage synced folders, trigger a sync and watch documents arrive, from the browser, using the spec 003 connector API (Ingestion/gdrive-connector/011).

## Problem

The Drive connector exists only as an API; testing or operating it needs curl or Swagger.

## Scope

Admin-only `/drive` page enabled in the sidebar; proxy routes for `/connectors/gdrive/*` and `GET /documents`.

## Non-scope

Upload UI, document detail/versions/download, quarantine decisions, user management (later milestone 14 specs). Backend changes.

## Functional requirements

- FR-WEBDRIVE-01: Next.js route handlers proxy `GET/DELETE /api/connectors/gdrive`, `GET /api/connectors/gdrive/auth-url`, `GET/POST /api/connectors/gdrive/folders`, `DELETE /api/connectors/gdrive/folders/{id}`, `POST /api/connectors/gdrive/sync` and `GET /api/documents` to the backend, forwarding only the `Authorization` header and JSON body; 401 without it. Status and body are relayed.
- FR-WEBDRIVE-02: `/drive` requires a session (FR-WEBAUTH-08); non-Admins see a "Admins only" message and no controls.
- FR-WEBDRIVE-03: Connection panel: when not connected, a "Connect Google Drive" button fetches the auth URL and navigates the browser to it; when connected, shows account email and status (`active` / `revoked` with a reconnect hint) and a Disconnect button. A 503 shows "Drive connector not configured on the server".
- FR-WEBDRIVE-04: The page reads `?gdrive=connected|error` and shows a success or failure notice.
- FR-WEBDRIVE-05: Folders: list (name, id, last synced); add by folder id or full Drive folder URL (id extracted client-side); remove; backend 404/409 shown as messages.
- FR-WEBDRIVE-06: "Sync now" posts a sync and shows "Sync queued".
- FR-WEBDRIVE-07: Documents list (title, source, latest version status) refreshed every 5 s while the page is open.
- FR-WEBDRIVE-08 (D-0197): an Imports section shows each file picked in the last day: waiting, downloading, not imported or failed with the reason, and then the same card as `/upload` (stage, checks, parsed output). It refreshes with the documents list. Hidden when there are no imports.

## Business rules

- BR-WEBDRIVE-01: Tokens stay as in spec 004: access token in memory, sent only via `authFetch`.

## Acceptance criteria

- AC-WEBDRIVE-01: Proxy routes forward the Authorization header and return 401 without it.
- AC-WEBDRIVE-02: Not connected → Connect button navigates to the URL from `auth-url`.
- AC-WEBDRIVE-03: Connected → email/status shown; add folder by URL posts the extracted id; remove and sync call the right routes.
- AC-WEBDRIVE-04: `?gdrive=error` shows an error notice; non-Admin sees no controls.
- AC-WEBDRIVE-05: A picked file is shown before its document exists, and a file that was not imported says why.
- AC-WEBDRIVE-06: An imported file shows the stage and checks the Upload page shows.

## Status

Approved (D-0059)
