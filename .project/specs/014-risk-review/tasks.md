# Tasks: Clearer risk review (WEBRRV)

Status: Approved (D-0186).

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [~] WebRiskReview/labels/001 Rename the button; show "Not fully checked"; accept the new check state
  - Covers: FR-WEBRRV-01, FR-WEBRRV-04, FR-WEBRRV-06, FR-WEBRRV-07, BR-WEBRRV-01, BR-WEBRRV-02, AC-WEBRRV-03, AC-WEBRRV-06
  - Depends on: WebRisk/actions/003
  - Batch: B1
  - Output: lib/documents.ts, components/documents/risk-actions.tsx, components/upload/{upload-report,check-list}.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-27. document-risk.test.tsx (AC-WEBRRV-03, AC-WEBRRV-06). Evaluator PASS 2026-12-27 (3 minors, all fixed afterwards). make verify passes, 349 tests. Not tried in a browser.
- [~] WebRiskReview/mark-safe/002 "Mark as safe" with its proxy and dialog
  - Covers: FR-WEBRRV-02, FR-WEBRRV-03, FR-WEBRRV-05, AC-WEBRRV-01, AC-WEBRRV-02, AC-WEBRRV-04, AC-WEBRRV-05
  - Depends on: WebRiskReview/labels/001, backend RiskReview/mark-safe/003
  - Batch: B1
  - Output: app/api/documents/[id]/versions/[versionId]/mark-safe/route.ts, components/documents/risk-actions.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-27. document-risk.test.tsx (AC-WEBRRV-01, 02, 04, 05), routes.test.ts (FR-WEBRRV-03). Evaluator PASS 2026-12-27 (3 minors, all fixed afterwards). make verify passes, 349 tests. Not tried in a browser.
