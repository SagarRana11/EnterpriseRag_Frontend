# Tasks: Users page and chat export (WEBCON)

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [~] WebConsole/users/001 User administration proxy and page
  - Covers: FR-WEBCON-01, FR-WEBCON-02, FR-WEBCON-03, FR-WEBCON-04, FR-WEBCON-05, AC-WEBCON-01, AC-WEBCON-02, AC-WEBCON-03
  - Depends on: -
  - Batch: B1
  - Output: app/users, app/api/admin/users, components/users, components/nav.ts, tests
  - Verify: make verify
  - Evidence: 2026-12-24. lib/access/routes.test.ts (AC-WEBCON-01); components/users/users-admin.test.tsx (AC-WEBCON-02, 03).
- [~] WebConsole/export/002 Export a conversation as Markdown
  - Covers: FR-WEBCON-06, BR-WEBCON-01, AC-WEBCON-04
  - Depends on: -
  - Batch: B1
  - Output: lib/agent/export.ts, components/orchestration/orchestration-page.tsx, tests
  - Verify: make verify
  - Evidence: 2026-12-24. lib/agent/export.test.ts, answer-feedback.test.tsx (AC-WEBCON-04).
