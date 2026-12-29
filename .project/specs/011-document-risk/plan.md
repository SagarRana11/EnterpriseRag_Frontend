# Plan: Document risk and quarantine actions (WEBRISK)

Status: Approved (D-0178)

- Proxies: `app/api/documents/[id]/versions/[versionId]/quarantine/route.ts` and `quarantine-decision/route.ts`, using `forwardJson` and `UUID` from `lib/access/proxy.ts`.
- lib: extend `DocumentRow` in `lib/documents.ts` with the risk fields; add `awaitingReview(version)` there.
- Components: `components/documents/risk-actions.tsx` (status, reason, dialogs built on `<Dialog>`), used by `upload-report.tsx` and, if approved, `drive-admin.tsx`.
- `upload-report.tsx`: keep `department_ids`, `status` and the risk fields from the list and polling replies; today `StoredDocument` drops them.
- `pipeline-workspace.tsx`: render `DocumentViewer` only for managers. `document-viewer.tsx:36` requests the original for everyone today, so other members get a 403 and read "Original document unavailable."
- `check-list.tsx`: add `picture_description` to the type and labels.
- No new dependency.
- Most of these files hold uncommitted owner work; start after it is committed.
