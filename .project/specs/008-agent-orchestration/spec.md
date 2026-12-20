# Spec: Agent orchestration view

Feature code: WEBORCH
Status: Implemented
Approved by: sagar rana Approved on: 2026-12-15 (D-0069)
Related ADRs: -

## Objective

Admins chat with the agent and watch every L1/L2 step live as a flow graph: classification, rewrite, plan with its sub-questions, per-sub-question expansions and HyDE, merged search with chunks and scores, evidence verdict, retries and the answer outcome. Backend contract: RAG_PROJ `docs/api/conversation-sse.md`, specs 008, 009, 010 (Admin-only `trace` event).

## Scope

Admin-only `/orchestration` page in the sidebar; proxies `POST /api/conversations` and `POST /api/conversations/{id}/messages` (SSE passthrough).

## Non-scope

Chat for non-Admins; conversation list or history reload; citation viewer; editing agent settings; replay of past turns.

## Functional requirements

- FR-WEBORCH-01: `POST /api/conversations` and `POST /api/conversations/{id}/messages` forward only `Authorization` and the JSON body; the messages route streams the backend body through unbuffered as `text/event-stream`; 401 without a token; 404 for a non-UUID id.
- FR-WEBORCH-02: `/orchestration` requires a session; non-Admins see "Admins only" and no controls.
- FR-WEBORCH-03: Split view: chat on the left (question box, streamed answer bubbles, "New conversation"); flow graph on the right.
- FR-WEBORCH-04: The flow graph builds from `step` and `trace` events: Classify → Rewrite → (L1: Search) or (L2: Plan → one lane per sub-question with its expansions and HyDE → Merged search → Evaluate → Retry loops) → Answer. A node is pending, running (its step arrived), done (its trace arrived), or failed/fallback.
- FR-WEBORCH-05: Clicking a node shows its details: the trace data in plain form; search nodes list hits with rank, title, pages, section, score and snippet.
- FR-WEBORCH-06: A summary strip shows intent, route (L1/L2), loops, outcome and elapsed time.

## Business rules

- BR-WEBORCH-01: Tokens as in spec 004 (in memory, `authFetch` only); the tenant is never sent.
- BR-WEBORCH-02: Unknown event, step or node names are ignored, not errors.

## Acceptance criteria

- AC-WEBORCH-01: Proxies forward Authorization and body, relay status, stream SSE, 401 without a token.
- AC-WEBORCH-02: An SSE byte stream split at arbitrary points parses into the same events.
- AC-WEBORCH-03: An L2 event sequence with 3 sub-questions and one retry yields 3 lanes, 2 search rounds, 1 retry and the answer outcome; an L1 sequence yields no lanes.
- AC-WEBORCH-04: Non-Admin sees no controls; Admin sends a question and sees answer tokens and graph nodes.

## Status

Implemented (D-0143); approved D-0069
