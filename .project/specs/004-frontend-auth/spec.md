# Spec: Frontend authentication

Feature code: WEBAUTH
Status: Approved
Approved by: sagar rana Approved on: 2026-12-07 (D-0049)
Related ADRs: -

## Objective

Users sign in to the web app, stay signed in across reloads, change a temporary password, and sign out, using the spec 002 auth API.

## Problem

Spec 002 shipped the auth API but left the login UI out of scope (milestone 14). The frontend (RAG_FRONTEND, D-0028) only has a health page, so nobody can use the app from a browser.

## Scope

Login page, session handling through a Next.js server-side proxy with an httpOnly refresh cookie (D-0048), forced password change screen, logout, route protection for app pages, and a minimal signed-in landing page showing the current user.

## Non-scope

Admin user management UI, chat UI, document UI (later milestone 14 specs). Self-registration, forgot password, SSO, MFA (spec 002 non-scope). Backend changes to `/auth/*`.

## Functional requirements

- FR-WEBAUTH-01: `/login` page with email and password fields; submits to the frontend route `POST /api/auth/login`.
- FR-WEBAUTH-02: `POST /api/auth/login` calls backend `POST /auth/login`; on success sets the refresh token in an httpOnly, Secure (except in development), SameSite=Strict cookie scoped to `/api/auth`, and returns the access token (plus `expires_in`) to the browser, which then loads the user from `GET /api/auth/me`. The refresh token never reaches browser JavaScript.
- FR-WEBAUTH-03: The access token is kept in memory only (React state), never in localStorage, sessionStorage or a readable cookie.
- FR-WEBAUTH-04: `POST /api/auth/refresh` reads the refresh cookie, calls backend `POST /auth/refresh`, replaces the cookie with the rotated token and returns a new access token. On page load the app calls it once to restore the session.
- FR-WEBAUTH-05: Backend calls that return 401 trigger one refresh attempt and one retry; if refresh fails the user is sent to `/login`.
- FR-WEBAUTH-06: `POST /api/auth/logout` calls backend `POST /auth/logout` with the caller's access token and the cookie's refresh token and clears the cookie, even if the backend call fails.
- FR-WEBAUTH-07: When `GET /auth/me` reports `must_change_password`, the app shows only the change-password screen (current, new, confirm), which calls backend `POST /auth/password`, until it succeeds.
- FR-WEBAUTH-10: `GET /api/auth/me` and `POST /api/auth/password` forward the browser's `Authorization` header to the backend (same-origin proxy, no CORS, FR-FND-08).
- FR-WEBAUTH-08: Pages other than `/login` require a session; without one the user is redirected to `/login` and returned to the requested page after signing in (same-origin paths only).
- FR-WEBAUTH-09: A signed-in landing page shows the user's email and role and a sign-out button.

## Non-functional requirements

- NFR-WEBAUTH-01: Forms are keyboard accessible with labelled fields and errors announced to screen readers.
- NFR-WEBAUTH-02: No new runtime dependency without owner approval (constitution approval boundaries).
- NFR-WEBAUTH-03: The frontend `make verify` stays green; route handlers and components have Vitest tests.

## Business rules

- BR-WEBAUTH-01: Error messages for failed login do not reveal whether the email exists (mirrors spec 002).
- BR-WEBAUTH-02: 429 from the backend shows "too many attempts, retry in N s" using `Retry-After`. Locked accounts get the same 401 as wrong credentials (backend does not reveal lockout).

## User scenarios

Given a valid user, When they sign in, Then they land on the home page and a reload keeps them signed in.
Given a user with a temporary password, When they sign in, Then they must change it before seeing anything else.
Given a signed-in user, When they sign out, Then the cookie is cleared and protected pages redirect to `/login`.

## Edge cases

Two tabs refreshing at once (rotation reuse detection would revoke all tokens): refresh calls are serialised per tab; a cross-tab race may sign the user out, accepted for now (D-0049, TD). Backend down: login shows a generic "service unavailable" message.

## Error handling

Backend errors are mapped to short user messages; raw backend bodies are not shown.

## Security and permissions

Refresh token only in httpOnly cookie (D-0048). `returnTo` limited to same-origin relative paths (no open redirect). Login and refresh are POST-only; SameSite=Strict blocks cross-site use of the cookie.

## Acceptance criteria

- AC-WEBAUTH-01: Valid credentials sign in and show the landing page with email and role.
- AC-WEBAUTH-02: Invalid credentials show a generic error; 429 shows the retry message.
- AC-WEBAUTH-03: The refresh token is set as an httpOnly cookie and is absent from responses readable by JavaScript.
- AC-WEBAUTH-04: Reloading a signed-in page restores the session via refresh.
- AC-WEBAUTH-05: An expired access token is refreshed transparently once; a failed refresh redirects to `/login`.
- AC-WEBAUTH-06: `must_change_password` users see only the change-password screen until it succeeds.
- AC-WEBAUTH-07: Logout clears the cookie and revokes the token on the backend.
- AC-WEBAUTH-08: Unauthenticated access to a protected page redirects to `/login` and returns afterwards; external `returnTo` values are ignored.

## Dependencies

Spec 002 auth API (Implemented, D-0036). RAG_FRONTEND skeleton (D-0028). Backend reachable from the Next.js server (`API_URL`, as used by `/api/health`).

## Open questions

None. Styling: CSS Modules, no new deps; cross-tab: accept re-login (D-0049).
