# Tasks: Evaluation admin (WEBEVAL)

Status: Approved (D-0166). Built 2026-12-23; `[x]` waits for the Evaluator and owner confirmation.

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [~] WebEval/proxies/001 Evaluation proxies, types, page shell and navigation
  - Covers: FR-WEBEVAL-01, FR-WEBEVAL-02, AC-WEBEVAL-01, AC-WEBEVAL-02
  - Depends on: backend Evaluation/golden-sets/001, backend Evaluation/run-job/003, backend Evaluation/synthetic-drafts/008
  - Batch: B1
  - Output: app/api/admin/eval/[...path]/route.ts, app/api/eval/drafts/[[...path]]/route.ts, lib/evaluation/{proxy,types}.ts, app/evaluation/page.tsx, components/nav.ts, tests
  - Verify: make verify
  - Evidence: lib/evaluation/proxy.test.ts; components/evaluation/evaluation-page.test.tsx (AC-WEBEVAL-02)
- [~] WebEval/drafts/002 Draft review and generation
  - Covers: FR-WEBEVAL-10, FR-WEBEVAL-11, FR-WEBEVAL-12, FR-WEBEVAL-13, AC-WEBEVAL-06
  - Depends on: WebEval/proxies/001, backend Evaluation/synthetic-drafts/008
  - Batch: B1
  - Output: components/evaluation/draft-review.tsx, lib/evaluation/draft.ts, tests
  - Verify: make verify
  - Evidence: components/evaluation/evaluation-page.test.tsx (AC-WEBEVAL-06, FR-WEBEVAL-13); lib/evaluation/draft.test.ts
- [~] WebEval/golden-sets/003 Golden set list and import
  - Covers: FR-WEBEVAL-03, AC-WEBEVAL-03
  - Depends on: WebEval/proxies/001, backend Evaluation/golden-sets/001
  - Batch: B2
  - Output: components/evaluation/golden-sets.tsx, tests
  - Verify: make verify
  - Evidence: components/evaluation/evaluation-page.test.tsx (AC-WEBEVAL-03)
- [~] WebEval/runs/004 Start a run, follow it, read the report and gate
  - Covers: FR-WEBEVAL-04, FR-WEBEVAL-05, FR-WEBEVAL-06, FR-WEBEVAL-07, AC-WEBEVAL-04, AC-WEBEVAL-05
  - Depends on: WebEval/golden-sets/003, backend Evaluation/run-job/003, backend Evaluation/report-gate/004
  - Batch: B2
  - Output: components/evaluation/{runs,run-report}.tsx, tests
  - Verify: make verify
  - Evidence: components/evaluation/evaluation-page.test.tsx (AC-WEBEVAL-04/05)
- [~] WebEval/feedback/005 Feedback queue with promotion
  - Covers: FR-WEBEVAL-09
  - Depends on: WebEval/drafts/002, backend Evaluation/feedback/006, backend Evaluation/admin-reads/009
  - Batch: B3
  - Output: components/evaluation/feedback-queue.tsx, tests
  - Verify: make verify
  - Evidence: components/evaluation/evaluation-page.test.tsx (FR-WEBEVAL-09)
- [~] WebEval/run-list/006 Run list and baseline picker
  - Covers: FR-WEBEVAL-08
  - Depends on: WebEval/runs/004, backend Evaluation/admin-reads/009
  - Batch: B3
  - Output: components/evaluation/runs.tsx, tests
  - Verify: make verify
  - Evidence: components/evaluation/evaluation-page.test.tsx (AC-WEBEVAL-04/05)
