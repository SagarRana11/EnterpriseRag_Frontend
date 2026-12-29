# Tasks: Upload page with per-check report (WEBUPLOAD)

Task IDs: `Milestone/task-name/NNN` (D-0023).

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

Plan: [upload check report plan](../../../../backend/docs/superpowers/plans/2026-12-09-upload-check-report.md). Batch B1: all three tasks, one Evaluator pass.

- [x] WebUpload/proxy-routes/001 Multipart upload proxy and document detail proxy
  - Covers: FR-WEBUPLOAD-01, AC-WEBUPLOAD-01
  - Depends on: RAG_PROJ Ingestion/check-report/014
  - Output: lib/upload/proxy.ts, app/api/documents/route.ts (POST), app/api/documents/[id]/route.ts, tests
  - Verify: npm test -- lib/upload app/api/documents
  - Evidence: 2026-12-09. lib/upload/proxy.ts `forwardUpload` (streams `request.body` with `duplex: "half"`, forwards only authorization + multipart content-type, 600 s timeout, relay); `POST` in app/api/documents/route.ts; app/api/documents/[id]/route.ts GET with UUID guard (404 otherwise). Tests: lib/upload/proxy.test.ts 5 passed.
- [x] WebUpload/precheck/002 Client extension and size pre-check
  - Covers: FR-WEBUPLOAD-03, AC-WEBUPLOAD-02
  - Depends on: -
  - Output: lib/upload/precheck.ts, tests
  - Verify: npm test -- lib/upload
  - Evidence: 2026-12-09. lib/upload/precheck.ts `precheck`, `ACCEPT`, `MAX_BYTES` (52428800 inclusive, case-insensitive extension). Tests 3 passed.
- [x] WebUpload/upload-page/003 /upload page, per-file cards, check list, polling
  - Covers: FR-WEBUPLOAD-02..06, BR-WEBUPLOAD-01..02, AC-WEBUPLOAD-02..04
  - Depends on: WebUpload/proxy-routes/001, WebUpload/precheck/002
  - Output: app/upload/page.tsx, components/upload/*, components/app-shell.tsx, tests
  - Verify: make verify (RAG_FRONTEND)
  - Evidence: 2026-12-09. app/upload/page.tsx, components/upload/{upload-report,check-list}.tsx + upload.module.css, sidebar "Upload" entry. Per-file cards, checklist from `latest_version.checks`, async poll loop (3 s, 10 min timeout, stops when nothing pending, on 4xx except 429, on unmount), network errors shown on upload and tolerated while polling, aria-live state; no `accept` filter on the picker (macOS Chrome greyed out valid .md files; pre-check explains rejections instead). Tests 11 passed. lint, typecheck, 115 tests, build pass; format:check fails only on components/auth/{auth,home}.module.css from uncommitted spec 005 work. Evaluator 1 round (batch 001..003): 1 major (unhandled fetch/json errors) fixed with tests; minors fixed (4xx stop, timeout 600 s, aria-live, focus ring); body-size limit checked: none for streamed route handlers (L-note).
- [x] WebUpload/parsed-view/004 View parsed output on the upload card
  - Covers: FR-WEBUPLOAD-07, AC-WEBUPLOAD-05
  - Depends on: WebUpload/upload-page/003, RAG_PROJ Ingestion/parsed-output/015
  - Output: app/api/documents/[id]/versions/[versionId]/parsed/route.ts, components/upload/parsed-view.tsx, upload-report.tsx, tests
  - Verify: make verify (RAG_FRONTEND)
  - Evidence: 2026-12-10. Proxy route with UUID guards; ParsedView (counts, elements with kind/page/section, raw JSON toggle); button only when parsing passed; load error shown. Tests: route 2, component 2; 200-element pages with "Show more". lint, typecheck, 121 tests pass. Evaluator PASS (batch with backend 015).
- [~] WebUpload/document-stage/005 Show how far each document is (D-0174)
  - Covers: FR-WEBUPLOAD-10, BR-WEBUPLOAD-03, AC-WEBUPLOAD-07, AC-WEBUPLOAD-08
  - Depends on: backend Chunking/list-index-state/014
  - Output: lib/upload/stage.ts, components/upload/{upload-report,pipeline-workspace}.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-24. 278 tests passed (stage 12, upload page AC-WEBUPLOAD-08), lint, typecheck, format pass. Not looked at in a browser. Pending: Evaluator.
- [~] WebUpload/live-checks/006 Show the running check (D-0208)
  - Covers: FR-WEBUPLOAD-13, AC-WEBUPLOAD-09
  - Depends on: backend Ingestion/live-checks/017
  - Output: components/upload/{check-list,document-card}.tsx, lib/upload/stage.ts, components/ui/ui.module.css, tests
  - Verify: make verify
  - Evidence: 2026-12-29. 397 tests passed, lint, typecheck and format pass. Not looked at in a browser. Pending: Evaluator.
