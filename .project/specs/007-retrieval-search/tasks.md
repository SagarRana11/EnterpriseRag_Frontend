# Tasks: Retrieval search page (WEBSEARCH)

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [x] WebSearch/proxy/001 `POST /api/retrieval/search` proxy route
  - Covers: FR-WEBSEARCH-01, AC-WEBSEARCH-01
  - Depends on: -
  - Batch: B1
  - Output: app/api/retrieval/search/route.ts, route.test.ts
  - Verify: make verify
  - Evidence: 2026-12-12. app/api/retrieval/search/route.ts: Authorization + body only, 10 s timeout, status/body relayed, 401 without token; route.test.ts 2 passed. Live: dev server returns 401 without token.
- [x] WebSearch/page/002 `/search` page: form, validation, results, degraded banner, recent queries, sidebar link
  - Covers: FR-WEBSEARCH-02..07, BR-WEBSEARCH-01, BR-WEBSEARCH-02, AC-WEBSEARCH-02..05
  - Depends on: WebSearch/proxy/001
  - Batch: B1
  - Output: app/search/page.tsx, components/search/{search-page,result-card}.tsx, search.module.css, tests, components/app-shell.tsx link
  - Verify: make verify
  - Evidence: 2026-12-12. /search page (RequireSession + AppShell "Search" link): query with counter and Enter-to-search, source select, document-id UUID validation, results with rank, text (Show more past 600 chars), citation (version, section path, pages, timestamps), fused/rerank/MMR scores, degraded banner, browser-measured time, empty and backend error messages, last 10 queries re-runnable. search-page.test.tsx 8 passed. make verify: lint, typecheck, tests 131 passed, build (/search, /api/retrieval/search), audit (high) pass; format:check fails only on pre-existing components/auth/{auth,home}.module.css.
