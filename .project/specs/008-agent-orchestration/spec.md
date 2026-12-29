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

Conversation list or history reload; citation viewer; editing agent settings; replay of past turns.

## Functional requirements

- FR-WEBORCH-01: `POST /api/conversations` and `POST /api/conversations/{id}/messages` forward only `Authorization` and the JSON body; the messages route streams the backend body through unbuffered as `text/event-stream`; 401 without a token; 404 for a non-UUID id.
- FR-WEBORCH-02: `/orchestration` requires a session; every member of a department can chat (D-0195); someone without a department sees a note and no controls. Only a Super Admin sees the steps and the sources.
- FR-WEBORCH-03: Split view: chat on the left (question box, streamed answer bubbles, "New conversation"); flow graph on the right.
- FR-WEBORCH-04: The flow graph builds from `step` and `trace` events: Classify → Rewrite → (L1: Search) or (L2: Plan → one lane per sub-question with its expansions and HyDE → Merged search → Evaluate → Retry loops) → Answer. A node is pending, running (its step arrived), done (its trace arrived), or failed/fallback.
- FR-WEBORCH-05: Clicking a node shows its details: the trace data in plain form; search nodes list hits with rank, title, pages, section, score and snippet.
- FR-WEBORCH-06: A summary strip shows intent, route (L1/L2), loops, outcome and elapsed time.
- FR-WEBORCH-07: The assistant is Home (`/`), without a menu item of its own (D-0204, replaces the `/orchestration` page). Home is only the assistant: the question box and example questions, without a search choice, a document list or system health (D-0205); the first question turns the page into the conversation, and "New conversation" returns to it. `/orchestration` redirects to `/`. A question from the command menu or from Search is asked on Home, also when Home is already open.

## Business rules

- BR-WEBORCH-01: Tokens as in spec 004 (in memory, `authFetch` only); the tenant is never sent.
- BR-WEBORCH-02: Unknown event, step or node names are ignored, not errors.

## Acceptance criteria

- AC-WEBORCH-01: Proxies forward Authorization and body, relay status, stream SSE, 401 without a token.
- AC-WEBORCH-02: An SSE byte stream split at arbitrary points parses into the same events.
- AC-WEBORCH-03: An L2 event sequence with 3 sub-questions and one retry yields 3 lanes, 2 search rounds, 1 retry and the answer outcome; an L1 sequence yields no lanes.
- AC-WEBORCH-04: Someone without a department sees no controls; a member chats without steps or sources and never sends "all" (D-0195); Admin sends a question and sees answer tokens and graph nodes.
- AC-WEBORCH-05: A question asked on Home is answered on Home, and the menu has no Assistant item.

## Status

Implemented (D-0143); approved D-0069
