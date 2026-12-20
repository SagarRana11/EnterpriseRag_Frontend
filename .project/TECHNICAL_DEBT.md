# Technical Debt Register (frontend)

Frontend debt. Format and rules as [RAG_PROJ register](../../backend/.project/TECHNICAL_DEBT.md); IDs share its sequence. Never delete entries.

## Open

### TD-0057 Departments page: members shown by id; browser prompts

- Type: code Severity: low Introduced: 2026-12-20, spec 009 B3 (D-0140)
- Description: backend `MembershipOut` has no email, so members not seen in a lookup show as user ids. Rename and purge confirmation use `window.prompt` (not accessible, unstyled).
- Impact: harder to read member lists; basic dialogs.
- Proposed fix: add `email` to backend `MembershipOut` (backend change); replace prompts with an in-page dialog.
- Owner/target: next departments UI change. Status: Open

### TD-0056 Restricted citations not rendered (FR-WEBACC-08)

- Type: code Severity: low Introduced: 2026-12-20, spec 009 B2 (D-0139)
- Description: backend returns `{n, department_id, restricted: true}` for citations outside the reader's scope; no frontend view shows citations from that route yet.
- Impact: none today; must be handled when a citations view is built.
- Proposed fix: render restricted entries as "Restricted source" without title or text.
- Owner/target: first frontend spec that shows conversation citations. Status: Open

### TD-0055 Access tags picker: Org-wide warning does not block submit; disabled label styling

- Type: code Severity: low Introduced: 2026-12-20, spec 009 B1 (D-0137)
- Description: `tagsReady` ignores `tagsProblem`, so Org-wide + non-public still submits and the backend `can_tag` returns 403 (shown as the upload/Drive error). The "Choose files" label sets `aria-disabled` but keeps the enabled look.
- Impact: one avoidable failed request; cosmetic.
- Proposed fix: include the Org-wide rule in readiness; disabled style on the label.
- Owner/target: spec 009 B2. Status: Open (item 1 resolved 2026-12-20 in B2: Org-wide forces Public; label styling open)

### TD-0029 Cross-tab refresh race can sign the user out

- Type: code Severity: low Introduced: 2026-12-07, spec 004 (D-0049)
- Description: each browser tab refreshes independently; two tabs rotating the same refresh token at once trip reuse detection (FR-AUTH-05), which revokes all of the user's tokens.
- Impact: occasional unexpected sign-out with several tabs open.
- Proposed fix: coordinate refresh across tabs (Web Locks API or BroadcastChannel).
- Owner/target: milestone 14 frontend. Status: Open
