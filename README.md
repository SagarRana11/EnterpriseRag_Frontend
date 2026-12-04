# EnterpriseRag frontend

Next.js (App Router, TypeScript) UI for EnterpriseRag. Specs, decisions and progress live in the
backend repo `RAG_PROJ` (`.project/`); this repo holds frontend code and its checks (D-0028).

## Run

Node 22. Backend running at `API_URL` (default `http://localhost:8000`).

```bash
cp .env.example .env   # optional; only API_URL
npm ci
npm run dev            # http://localhost:3000 shows backend health
```

## Verify

`make verify`: lint, typecheck, Prettier, Vitest, build, npm audit.
