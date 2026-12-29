# Tasks: Google Drive admin page (WEBDRIVE)

Task IDs: `Milestone/task-name/NNN` (D-0023).

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [x] WebDrive/drive-page/001 Proxy routes and /drive admin page
  - Covers: FR-WEBDRIVE-01..07, BR-WEBDRIVE-01, AC-WEBDRIVE-01..04
  - Depends on: spec 003 Ingestion/gdrive-connector/011
  - Output: RAG_FRONTEND app/api/connectors/gdrive/_, app/api/documents, app/drive, components/drive/_, lib/drive/*, tests
  - Verify: make verify (RAG_FRONTEND)
  - Evidence: 2026-12-09. lib/drive/proxy.ts (Authorization-only forwarding, JSON body, 15 s for POST), catch-all `app/api/connectors/gdrive/[[...path]]` with per-method path allowlist (UUID folder ids, callback unreachable), `app/api/documents`; `/drive` page + `components/drive/drive-admin.tsx` (connect with Google-host check on auth URL, status/revoked reconnect, disconnect, folders by id or Drive URL with id shown, remove/add errors shown, sync now, documents polled 5 s with in-flight/hidden guard, `?gdrive=` notices, Admin only); sidebar link. Tests: folder-id, proxy, route allowlist, page behaviour. make verify exit 0 (89 tests, build, audit 0). Evaluator 1 round: 2 majors + minors 3–8 fixed. Live Google check pending owner Drive credentials.
- [~] WebDrive/import-progress/002 Show imports with the Upload card (D-0197)
  - Covers: FR-WEBDRIVE-08, AC-WEBDRIVE-05, AC-WEBDRIVE-06
  - Depends on: backend Ingestion/import-progress
  - Output: components/drive/{drive-imports,drive-admin,drive-picker}.tsx, components/upload/{document-card,upload-report}.tsx, connector proxy route, tests
  - Verify: make verify
  - Evidence: 2026-12-29. Page, picker, upload and proxy tests pass. Not looked at in a browser. Pending: Evaluator.
