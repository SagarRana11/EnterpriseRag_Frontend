# Getting Started — EnterpriseRag Frontend

Next.js 16 (App Router, TypeScript, React 19) UI for EnterpriseRag. Specs, decisions and progress
live in the backend repo `RAG_PROJ` (`.project/`); this repo holds frontend code only (D-0028).

## Prerequisites

- **Node 22** (`.nvmrc` pins it; `nvm use` picks it up) and npm
- **Backend** (`RAG_PROJ`) running and reachable at `API_URL` (default `http://localhost:8000`)
- Docker (optional, for the container image)

## 1. Install

```bash
nvm use        # Node 22
npm ci         # exact versions from package-lock.json
```

## 2. Configure

```bash
cp .env.example .env
```

| Variable  | Default                 | Purpose                                         |
| --------- | ----------------------- | ----------------------------------------------- |
| `API_URL` | `http://localhost:8000` | Backend base URL. Read server-side per request. |

`API_URL` is server-only. Never prefix secrets with `NEXT_PUBLIC_` — those are shipped to the
browser. `.env` is git-ignored.

## 3. Run (dev)

```bash
npm run dev
```

Open <http://localhost:3000>. The home page shows backend health. If it reports an error, check
the backend is up and `API_URL` is correct (`curl $API_URL/health`).

## How the frontend talks to the backend

The browser never calls the backend directly. Route handlers under `app/api/` act as a same-origin
proxy (FR-FND-08), so no CORS setup is needed:

```
browser ──► /api/health (Next.js, app/api/health/route.ts) ──► ${API_URL}/health
```

The proxy uses a 5 s timeout and returns `502 {"error":"backend unreachable"}` when the backend
cannot be reached.

## Project layout

```
app/
  layout.tsx              root layout
  page.tsx                home page (backend health)
  api/health/route.ts     proxy to backend /health (+ route.test.ts)
components/
  health-status.tsx       health display component (+ .test.tsx)
Dockerfile                standalone production image
Makefile                  `make verify` quality gate
.github/workflows/verify.yml   CI: runs `make verify` on push / PR
```

Tests sit next to the code they cover as `*.test.ts(x)`.

## Scripts

| Command                | What it does                     |
| ---------------------- | -------------------------------- |
| `npm run dev`          | Dev server on port 3000          |
| `npm run build`        | Production build (standalone)    |
| `npm start`            | Serve the production build       |
| `npm test`             | Vitest (jsdom + Testing Library) |
| `npm run lint`         | ESLint                           |
| `npm run typecheck`    | `tsc --noEmit`                   |
| `npm run format:check` | Prettier check                   |

## Verify before pushing

```bash
make verify
```

Runs lint, typecheck, Prettier check, tests, build and `npm audit --audit-level=high` — the same
gate CI runs. Fix formatting with `npx prettier --write .`.

## Docker

```bash
docker build -t enterprise-rag-frontend .
docker run --rm -p 3000:3000 -e API_URL=http://host.docker.internal:8000 enterprise-rag-frontend
```

`API_URL` is read at runtime, so one image works in every environment. Inside the Compose stack
(backend repo), set `API_URL` to the backend service name, e.g. `http://api:8000`.

## Troubleshooting

- **Health shows "backend unreachable"** — backend not running, wrong `API_URL`, or (in Docker)
  `localhost` points at the container; use `host.docker.internal` or the Compose service name.
- **Engine / install errors** — wrong Node version; run `nvm use`.
- **CI fails on format** — run `npx prettier --write .` and commit.

### Signing in to the web app

Open the frontend and sign in at `/login` with the seeded Admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`); a temporary password must be changed first. The refresh token is an httpOnly cookie marked `Secure` in every mode except `next dev` ([spec 004](.project/specs/004-frontend-auth/spec.md), D-0048). Browsers accept Secure cookies over plain HTTP only on `localhost`, so a production build opened by LAN or Docker host IP never keeps the session: use `localhost` or HTTPS.
