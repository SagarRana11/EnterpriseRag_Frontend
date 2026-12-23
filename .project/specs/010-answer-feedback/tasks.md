# Tasks: Answer feedback (WEBFB)

Status: Draft. Do not start before the spec is approved.

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [ ] WebFeedback/proxy/001 Feedback proxy route
  - Covers: FR-WEBFB-01, AC-WEBFB-01
  - Depends on: backend Evaluation/feedback/006
  - Batch: B1
  - Output: app/api/conversations/[id]/messages/[messageId]/feedback/route.ts, tests
  - Verify: make verify
  - Evidence:
- [ ] WebFeedback/buttons/002 Rating buttons on each finished answer
  - Covers: FR-WEBFB-02, FR-WEBFB-03, FR-WEBFB-04, AC-WEBFB-02, AC-WEBFB-03, AC-WEBFB-04
  - Depends on: WebFeedback/proxy/001
  - Batch: B1
  - Output: components/orchestration/answer-feedback.tsx, orchestration-page.tsx, components/ui/icons.tsx, tests
  - Verify: make verify
  - Evidence:
