# Plan: Frontend authentication (WEBAUTH)

## Technical approach

All code in RAG_FRONTEND (D-0028); no backend change. Next.js App Router route handlers under `app/api/auth/` proxy the backend `/auth/*` (same-origin, FR-FND-08) using `API_URL` read per request, as `app/api/health/route.ts` does.

- `lib/auth/cookie.ts`: refresh cookie name, options (httpOnly, SameSite=Strict, path `/api/auth`, Secure unless `NODE_ENV=development`, max-age 7 days).
- `lib/auth/backend.ts`: `backendFetch(path, init)` with 5 s timeout; maps network errors to 502.
- Route handlers: `login`, `refresh`, `logout` (cookie handling), `me`, `password` (Authorization pass-through).
- Client: `components/auth/session-provider.tsx` (React context: access token in memory, user, `authFetch` with one refresh+retry on 401, single in-flight refresh promise per tab, restore on mount), `components/auth/require-session.tsx` (redirect to `/login?returnTo=`, show change-password screen when `must_change_password`).
- Pages: `app/login/page.tsx`, `app/page.tsx` becomes the protected landing page (email, role, sign out, health status kept). `lib/auth/return-to.ts` validates `returnTo` (starts with `/`, not `//`, no backslash).
- Styling: CSS Modules (D-0049).

## Affected modules

RAG_FRONTEND only. Backend untouched.

## Architecture changes (ADR links)

None. Token transport per D-0048.

## Database changes

None.

## API / contract changes

Frontend-internal routes: `POST /api/auth/login|refresh|logout|password`, `GET /api/auth/me`.

## Settings

None new (`API_URL` exists).

## Integration points

Backend `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/password` (spec 002).

## Testing strategy

Vitest: route handlers with mocked `fetch` (cookie flags, no refresh token in body, logout clears cookie on backend failure, 429 passthrough); `return-to` unit tests; components with Testing Library (login errors, change-password gate, redirect). Live check: sign in against the running stack.

## Risks

Cross-tab refresh race (TD-0029, accepted D-0049). Secure cookie over plain HTTP in non-dev local runs: handled by the `NODE_ENV` rule.
