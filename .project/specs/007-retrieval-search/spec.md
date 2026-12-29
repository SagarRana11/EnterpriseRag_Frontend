# Spec: Retrieval search page

Feature code: WEBSEARCH
Status: Approved
Approved by: sagar rana Approved on: 2026-12-12 (D-0067)
Related ADRs: -

## Objective

Admins type a query in the browser and see the chunks the retrieval pipeline returns, with citations, per-stage scores and any degraded stage, to test and tune retrieval. Backend contract: RAG_PROJ spec 005 FR-RET-07..09 (`POST /retrieval/search`).

## Problem

Trying retrieval needs curl with a hand-copied token today; the Grafana dashboard shows latency, not results.

## Scope

Admin-only `/search` page in the sidebar; proxy `POST /api/retrieval/search`.

## Non-scope

Answer generation or chat (Agent L1), saved queries or history beyond the page session, editing retrieval settings, document picker for `document_ids` (ids are typed or pasted).

## Functional requirements

- FR-WEBSEARCH-01: `POST /api/retrieval/search` forwards the JSON body to the backend with only the `Authorization` header and relays status and body (spec 005/006 pattern); 401 without a token; timeout 10 s (rerank and embedding are remote calls).
- FR-WEBSEARCH-02: `/search` requires a session; everyone except Super Admins and Dept Admins sees "Admins only" and no controls. A Dept Admin can choose among the departments they administer and Org-wide, without "All" (D-0195).
- FR-WEBSEARCH-03: Form: query (required, 1..2000 chars, counter), optional source filter (any | upload | gdrive), optional document ids (comma or newline separated UUIDs, validated client-side); Enter or "Search" submits; the button is disabled while a request runs.
- FR-WEBSEARCH-04: Results list in rank order: rank, chunk text, citation (title, filename, version, section path, pages; timestamps when present) and scores (fused, rerank, MMR rank). Long text is clamped with "Show more".
- FR-WEBSEARCH-05: A banner lists `degraded` stages in plain words (dense search, rerank, diversity), and shows the request time measured in the browser.
- FR-WEBSEARCH-06: Empty result shows "No matching chunks"; backend 422/503/429 messages are shown as is; 502 shows "backend unreachable".
- FR-WEBSEARCH-07: The last 10 queries of the page session are listed and can be re-run with one click.

## Business rules

- BR-WEBSEARCH-01: Tokens as in spec 004 (in memory, `authFetch` only); the tenant is never sent from the browser.
- BR-WEBSEARCH-02: The page shows only what the backend returns; it does not re-rank or filter results.

## Acceptance criteria

- AC-WEBSEARCH-01: The proxy forwards Authorization and body, relays status, returns 401 without a token.
- AC-WEBSEARCH-02: Empty query, > 2000 chars or a bad UUID shows an error without a request.
- AC-WEBSEARCH-03: A result shows each hit's text, citation and scores in order, and the degraded banner when the backend reports one.
- AC-WEBSEARCH-04: Viewers and contributors see no controls; a Dept Admin searches and never sends "all" (D-0195).
- AC-WEBSEARCH-05: 503 and empty results show their messages; a recent query re-runs.

## Status

Approved (D-0067)
