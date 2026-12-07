# Tasks: Frontend authentication (WEBAUTH)

Task IDs: `Milestone/task-name/NNN` (D-0023).

Markers: `[ ]` todo, `[~]` in progress, `[x]` done, `[!]` blocked (give reason).

- [x] WebAuth/proxy-routes/001 Auth route handlers with httpOnly refresh cookie
  - Covers: FR-WEBAUTH-02, FR-WEBAUTH-04, FR-WEBAUTH-06, FR-WEBAUTH-10, BR-WEBAUTH-02, AC-WEBAUTH-03, AC-WEBAUTH-07
  - Depends on: -
  - Output: RAG_FRONTEND app/api/auth/*, lib/auth/{cookie,backend}.ts, tests
  - Verify: make check-frontend
  - Evidence: 2026-12-07. RAG_FRONTEND app/api/auth/{login,refresh,logout,me,password}/route.ts, lib/auth/{cookie,backend}.ts. Refresh token only in `rag_refresh` cookie (HttpOnly, SameSite=Strict, Path=/api/auth, Secure outside dev); body carries access_token + expires_in only. Refresh clears cookie on any 4xx; logout retries via refresh when the access token is missing/expired so the token is always revoked; password route stores the rotated pair (FR-AUTH-09 revokes all). Vitest app/api/auth/routes.test.ts. TD-0030 found (login rate limit sees proxy IP). Evaluator: 1 major (logout not revoking with stale token) fixed; minor (cookie left on 422) fixed.
- [x] WebAuth/session-client/002 Session provider, authFetch with refresh-retry, returnTo guard
  - Covers: FR-WEBAUTH-03, FR-WEBAUTH-04, FR-WEBAUTH-05, FR-WEBAUTH-08, AC-WEBAUTH-04, AC-WEBAUTH-05, AC-WEBAUTH-08
  - Depends on: WebAuth/proxy-routes/001
  - Output: RAG_FRONTEND components/auth/*, lib/auth/return-to.ts, tests
  - Verify: make check-frontend
  - Evidence: 2026-12-07. components/auth/session-provider.tsx: access token in a ref only; restore on mount via refresh+me; authFetch one refresh+retry on 401, single in-flight refresh per tab (cross-tab TD-0029); changePassword refreshes first so 401 means wrong password. lib/auth/return-to.ts resolves with URL parser, rejects control chars/whitespace/backslash and other origins. Tests lib/auth/return-to.test.ts, components/auth/auth-flow.test.tsx. Evaluator: 1 blocker (open redirect via "/\t/evil.example") fixed with regression cases.
- [x] WebAuth/pages/003 Login page, change-password gate, landing page
  - Covers: FR-WEBAUTH-01, FR-WEBAUTH-07, FR-WEBAUTH-09, NFR-WEBAUTH-01, BR-WEBAUTH-01, AC-WEBAUTH-01, AC-WEBAUTH-02, AC-WEBAUTH-06
  - Depends on: WebAuth/session-client/002
  - Output: RAG_FRONTEND app/login/_, app/page.tsx, components/auth/_, CSS modules, tests; live sign-in check
  - Verify: make check-frontend
  - Evidence: 2026-12-07. /login (Suspense + LoginForm), ChangePasswordForm gate in RequireSession, landing page with email/role/sign out + health status, SessionProvider in layout, CSS Modules (D-0049), no new deps (fireEvent instead of user-event). Vitest alias for "@/". make check-frontend exit 0: 52 tests, build, npm audit 0. Live sign-in not run: stack cannot start, .env missing MINIO_ROOT_PASSWORD etc. (owner .env alignment). Evaluator minor fixed: AC-01 test now asserts email and role after login.
