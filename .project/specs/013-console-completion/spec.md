# Spec: Users page and chat export

Feature code: WEBCON
Status: Approved
Approved by: owner-delegated (D-0178)
Related ADRs: -

## Objective

Close two gaps of backend roadmap step 16: accounts can only be created with a raw API call, and a conversation cannot be taken out of the chat.

## Backend contract

`backend/backend/app/modules/auth/api.py` (`/admin/users`, Super Admin only, FR-AUTH-08):

- `GET /admin/users`; `POST /admin/users` `{email, password, role}`; `PATCH /admin/users/{id}` `{role?, is_active?}`; `POST /admin/users/{id}/reset-password` `{password}` (204).
- 409 when an admin would demote or disable themselves, when the last active admin would be lost, or when the email exists.
- Passwords have 12 to 128 characters and are temporary: the person sets their own at the next sign-in.

Export needs no backend call: the page already holds the conversation.

## Functional requirements

- FR-WEBCON-01: A proxy forwards only the four routes above; any other path or method is a 404, a missing token a 401.
- FR-WEBCON-02: `/users` lists accounts by email with type and state (active, disabled, has to set a password). It is in the menu for Super Admins only.
- FR-WEBCON-03: A form creates an account with an email, a temporary password and a type.
- FR-WEBCON-04: Changing the type, disabling, enabling and resetting a password each ask first in a dialog that says what will happen. Your own account has no actions.
- FR-WEBCON-05: When the backend refuses, its reason is shown.
- FR-WEBCON-06: The chat has an "Export" button that saves the questions and answers of the conversation as a Markdown file. An interrupted, partial or conflicting answer is marked as such.

## Business rules

- BR-WEBCON-01: The export holds no passages, titles or steps: the file leaves the app and its access rules (backend D-0101).

## Acceptance criteria

- AC-WEBCON-01: The proxy reaches the four routes and nothing else.
- AC-WEBCON-02: The list shows each state, no actions on your own account, and nothing for people who are not Super Admins.
- AC-WEBCON-03: Creating works; the other changes are sent only after confirming; a refusal shows its reason.
- AC-WEBCON-04: The exported text holds questions, answers and marks, and no passages.

## Out of scope

- A settings page: the backend has no route to read or change configuration.
- Export of earlier conversations: the page does not list them (spec 008).
- Chat for people who are not Super Admins: spec 008 keeps the page for Super Admins.
