# Plan: Users page and chat export (WEBCON)

- Proxy: `app/api/admin/users/[[...path]]/route.ts` with an allowlist in `lib/access/proxy.ts`, as for departments.
- Page: `app/users/page.tsx`, `components/users/users-admin.tsx`, dialogs from `components/ui`.
- Export: `lib/agent/export.ts` (pure text and a download helper), button in the chat's composer row.
- No new dependency.
