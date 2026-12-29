# Tasks: One Documents page (WEBDOCS)

Plan for [spec.md](spec.md). Built in one go on the owner's instruction (2026-12-29), nothing committed.

**Architecture:** one list (`GET /documents`) feeds the table and the open document, so there is one poll instead of one per card. Google Drive state lives in its own hook that does nothing for people who are not Super Admins. The open document is a query parameter.

**Limits:** no new dependency, no backend change; [design-system.md](../../design-system.md) and `lib/ui/design.test.ts` apply. While a document is checked the list is asked every 3 s, for at most 10 min per document; while one is indexed every 10 s, for at most 2 h; a Super Admin's page asks every 5 s, because synced folders add documents on their own.

## Files

| File                                       | Holds                                              |
| ------------------------------------------ | -------------------------------------------------- |
| `components/documents/use-documents.ts`    | the list, polling, uploads in progress             |
| `components/documents/use-drive.ts`        | connection, folders, imports, sign-in              |
| `components/documents/documents-page.tsx`  | layout, address, notices, drop anywhere, delete    |
| `components/documents/document-table.tsx`  | the table and the files that are not documents yet |
| `components/documents/document-detail.tsx` | the open document                                  |
| `components/documents/add-documents.tsx`   | the add dialog                                     |
| `components/documents/synced-folders.tsx`  | the connected account and its folders              |
| `components/access/department-view.tsx`    | gains `folded`; loses `wide`                       |
| `components/upload/pipeline-workspace.tsx` | works before parsed content exists                 |

`upload-report`, `document-card`, `drive-admin`, `drive-imports`, `add-from-drive` and `file-viewer` go away; their tests move to `components/documents`.

## Review focus

1. A reply to an older request arrives after an action: it must not put the old state back.
2. A file is dropped where the caller may not add, or while the dialog is open: said plainly, never lost or sent twice.
3. The open document is deleted by someone else: a message and a way back, not an empty page.
4. An upload fails after the person moved to another department: the failure stays in view.
5. Text or a link dragged over the page is not a file: nothing happens.

## Tasks

- [~] WebDocs/detail/001 Folding department list; processing steps before parsed content
  - Covers: FR-WEBDOCS-05, 06; AC-WEBDOCS-06
  - Verify: npx vitest run components/documents components/upload
- [~] WebDocs/page/002 Table, add dialog, drop anywhere, synced folders, address
  - Covers: FR-WEBDOCS-02..04, 07..09; AC-WEBDOCS-01, 03, 05
  - Verify: npx vitest run components/documents
- [~] WebDocs/route/003 Menu, redirects, removal of the old pages, guide and decision
  - Covers: FR-WEBDOCS-01; AC-WEBDOCS-02, 04, 07
  - Verify: make verify; look at 1440, 1024 and 390 px in both themes

Evidence: 2026-12-29. Every part of `make verify` passes. Looked at in Chrome with made-up data at 1440, 1024 and 390 px, light and dark: no sideways scroll, no console errors; an open document gets 1078 px at 1440 px (AC-WEBDOCS-02). Pending: owner's look with real data, Evaluator.
