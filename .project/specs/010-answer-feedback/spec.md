# Spec: Answer feedback

Feature code: WEBFB
Status: Approved
Approved by: owner-delegated (D-0178)
Related ADRs: -

## Objective

Let a person rate an assistant answer up or down in the chat. Backend spec 017 (FR-EVL-18) stores the rating; a Super Admin can turn a thumbs-down into a test question (spec 012 here). Source: bridge report `Rag/bridge/reports/2026-12-23-e062f12..3c9b81f.md`.

## Backend contract

`backend/backend/app/modules/evaluation/api.py:142-170`, `schemas.py:118-125`:

- `PUT /conversations/{conversation_id}/messages/{message_id}/feedback`, body `{rating: "up" | "down"}`, returns `{message_id, rating, updated_at}`.
- `GET` on the same path returns the same shape, with `rating: null` when not rated.
- 404 when the message is not an assistant message in the caller's own conversation.
- There is no comment field and no way to clear a rating.

## Scope

Proxy and rating buttons on `/orchestration`.

## Functional requirements

- FR-WEBFB-01: `PUT /api/conversations/{id}/messages/{messageId}/feedback` forwards only Authorization and the JSON body; 401 without a token; 404 for a non-UUID id (backend FR-EVL-18, api.py:142).
- FR-WEBFB-02: Each finished answer shows "Good answer" and "Bad answer" buttons beside Copy. They appear only when the turn has a message id, which arrives in the `done` event (backend docs/api/conversation-sse.md; `lib/agent/flow.ts` `messageId`).
- FR-WEBFB-03: The chosen rating is shown as pressed (`aria-pressed`). Choosing the other one replaces it. Pressing the chosen one again does nothing, because the backend cannot clear a rating (schemas.py:118).
- FR-WEBFB-04: If saving fails, the earlier rating comes back and a message says it was not saved.

## Acceptance criteria

- AC-WEBFB-01: The proxy forwards Authorization and body, relays the status, and rejects a missing token or bad id.
- AC-WEBFB-02: Rating a finished answer sends `{rating}` for the right conversation and message; changing it sends the new value.
- AC-WEBFB-03: An interrupted answer or one still streaming has no rating buttons.
- AC-WEBFB-04: A failed save restores the earlier rating and shows an error.

## Out of scope

- A comment with the rating: the backend has no field for it.
- Reading ratings back with `GET`: the page does not reload past turns (spec 008 non-scope).
- Chat for people who are not Super Admins (spec 008 non-scope).

## Open questions

1. The chat page is Super Admin only (`components/orchestration/orchestration-page.tsx:120`), so only Super Admins could rate answers, although the backend accepts any signed-in owner. Decided (D-0178): shipped on this page; who may open the chat is unchanged.
2. Is a comment on thumbs-down wanted? Decided (D-0178): not now; the backend has no field for it.
