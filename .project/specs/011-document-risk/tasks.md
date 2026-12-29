# Tasks: Document risk and quarantine actions (WEBRISK)

Status: Approved (D-0178).

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [~] WebRisk/gates/001 Gate the original-document pane by access rules; label the picture check
  - Covers: FR-WEBRISK-06, FR-WEBRISK-07, AC-WEBRISK-04
  - Depends on: backend Access/001-008, WebAcc/ability/003
  - Batch: B1
  - Output: components/upload/{upload-report,pipeline-workspace,check-list}.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-24. components/upload/document-risk.test.tsx (AC-WEBRISK-04, FR-WEBRISK-07).
- [~] WebRisk/proxies/002 Quarantine and quarantine-decision proxies
  - Covers: FR-WEBRISK-01, AC-WEBRISK-01
  - Depends on: backend InjectionRisk/ingestion-outcomes/003
  - Batch: B1
  - Output: app/api/documents/[id]/versions/[versionId]/{quarantine,quarantine-decision}/route.ts, tests
  - Verify: make verify
  - Evidence: 2026-12-24. lib/access/routes.test.ts (AC-WEBRISK-01).
- [~] WebRisk/actions/003 Risk status with reason; quarantine, approve and reject with dialogs
  - Covers: FR-WEBRISK-02, FR-WEBRISK-03, FR-WEBRISK-04, FR-WEBRISK-05, AC-WEBRISK-02, AC-WEBRISK-03, AC-WEBRISK-05
  - Depends on: WebRisk/gates/001, WebRisk/proxies/002
  - Batch: B1
  - Output: lib/documents.ts, components/documents/risk-actions.tsx, components/upload/upload-report.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-24. components/documents/risk-actions.tsx; document-risk.test.tsx (AC-WEBRISK-02, 03, 05).
