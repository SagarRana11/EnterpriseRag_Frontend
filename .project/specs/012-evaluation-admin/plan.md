# Plan: Evaluation admin (WEBEVAL)

Status: Approved (D-0166)

- Proxies: `app/api/admin/eval/[...path]/route.ts` and `app/api/eval/drafts/[[...path]]/route.ts`, with allowlist functions in `lib/evaluation/proxy.ts` (pattern: `lib/access/proxy.ts`). The import streams multipart as `lib/upload/proxy.ts` does. `baseline`, `format` and `status` are the only query parameters passed on.
- lib: `lib/evaluation/types.ts` from backend `evaluation/schemas.py` and `report.py`; `lib/evaluation/draft.ts` for the answer and evidence rule.
- Components: `components/evaluation/{golden-sets,run-form,run-report,feedback-queue,draft-review}.tsx`. Reuse `DepartmentScopeSelect`, `<Dialog>`, `ui.status`, `ui.empty`.
- Page: `app/evaluation/page.tsx`; `components/nav.ts` gets the page key, an icon and a `Need` that matches the `departments` one (Super Admin or Dept Admin).
- Departments: names from `GET /api/departments`; a draft without a department is Super Admin only (`evaluation/service.py:393`).
- No new dependency.
