# Technical Debt Register (frontend)

Frontend debt. Format and rules as [RAG_PROJ register](../../RAG_PROJ/.project/TECHNICAL_DEBT.md); IDs share its sequence. Never delete entries.

## Open

### TD-0029 Cross-tab refresh race can sign the user out

- Type: code Severity: low Introduced: 2026-12-07, spec 004 (D-0049)
- Description: each browser tab refreshes independently; two tabs rotating the same refresh token at once trip reuse detection (FR-AUTH-05), which revokes all of the user's tokens.
- Impact: occasional unexpected sign-out with several tabs open.
- Proposed fix: coordinate refresh across tabs (Web Locks API or BroadcastChannel).
- Owner/target: milestone 14 frontend. Status: Open
