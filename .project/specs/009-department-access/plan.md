# Plan: Department access (WEBACC)

Status: Approved

- Proxies: `app/api/access/me`, `app/api/departments/[[...path]]`, `app/api/admin/departments/[[...path]]`, `app/api/documents/[id]/access`, optionally `app/api/admin/conversations/*`.
- lib: `lib/access/` (types from backend access/schemas.py, CASL ability builder from `rules`), department fetch hook.
- components: `components/access/department-picker.tsx`, `classification-select.tsx`; reuse in upload, drive-admin, drive-picker, search, orchestration.
- Pages: `/departments` admin page (departments + members); document access editor.
- Replace `user.role === "admin"` gates (upload-report.tsx:187,234, search-page.tsx:56, drive-admin.tsx:101, orchestration-page.tsx:53) with ability checks; Drive stays Super Admin.
- New dependency `@casl/ability` needs owner approval.
