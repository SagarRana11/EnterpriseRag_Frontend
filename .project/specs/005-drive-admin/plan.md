# Plan: Google Drive admin page

- Proxy: `lib/proxy.ts` `forward(request, path, method)` built on `lib/auth/backend.ts`; catch-all route `app/api/connectors/gdrive/[[...path]]/route.ts` (path allowlist: "", auth-url, folders, folders/{uuid}, sync) and `app/api/documents/route.ts`.
- Page: `app/drive/page.tsx` → `RequireSession` + `AppShell` + `components/drive/drive-admin.tsx` (client, uses `authFetch`), `drive.module.css`.
- Sidebar: `AppShell` gets an `active` prop; "Google Drive" becomes a link.
- Folder id parsing: `lib/drive/folder-id.ts`.
- Tests: Vitest for proxy routes, folder-id, page behaviour with mocked fetch.
- Backend `.env`: `GDRIVE_CONNECTED_REDIRECT_URL=http://localhost:3000/drive`.
