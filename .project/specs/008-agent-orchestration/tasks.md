# Tasks: Agent orchestration view (WEBORCH)

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [x] WebOrch/proxy/001 Conversation proxies with SSE passthrough
  - Covers: FR-WEBORCH-01, AC-WEBORCH-01
  - Depends on: RAG_PROJ Agent/trace-events/001
  - Batch: B1
  - Output: app/api/conversations/route.ts, app/api/conversations/[id]/messages/route.ts, lib/agent/proxy.ts, tests
  - Verify: make verify
  - Evidence: lib/agent/proxy.test.ts (AC-WEBORCH-01). Frontend lint, typecheck, vitest 179 passed, build ok (/orchestration built); format:check fails only on 2 pre-existing auth CSS files. Evaluator PASS, no blockers; minor 1 fixed (create forwards the client body), 2 logged TD-0058, 3-4 accepted (2026-12-20).
- [x] WebOrch/flow/002 SSE parser and flow reducer
  - Covers: FR-WEBORCH-04, BR-WEBORCH-02, AC-WEBORCH-02, AC-WEBORCH-03
  - Depends on: -
  - Batch: B1
  - Output: lib/agent/{sse,flow}.ts, tests
  - Verify: make verify
  - Evidence: lib/agent/sse.test.ts (AC-WEBORCH-02), lib/agent/flow.test.ts (AC-WEBORCH-03). Frontend lint, typecheck, vitest 179 passed, build ok (/orchestration built); format:check fails only on 2 pre-existing auth CSS files. Evaluator PASS, no blockers; minor 1 fixed (create forwards the client body), 2 logged TD-0058, 3-4 accepted (2026-12-20).
- [x] WebOrch/page/003 `/orchestration` page: chat, flow graph, node details, summary, sidebar link
  - Covers: FR-WEBORCH-02, FR-WEBORCH-03, FR-WEBORCH-05, FR-WEBORCH-06, BR-WEBORCH-01, AC-WEBORCH-04
  - Depends on: WebOrch/proxy/001, WebOrch/flow/002
  - Batch: B1
  - Output: app/orchestration/page.tsx, components/orchestration/*, components/app-shell.tsx
  - Verify: make verify
  - Evidence: components/orchestration/orchestration-page.test.tsx (AC-WEBORCH-04). Frontend lint, typecheck, vitest 179 passed, build ok (/orchestration built); format:check fails only on 2 pre-existing auth CSS files. Evaluator PASS, no blockers; minor 1 fixed (create forwards the client body), 2 logged TD-0058, 3-4 accepted (2026-12-20).
