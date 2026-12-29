# Plan: Clearer risk review (WEBRRV)

Status: Approved (D-0186)

- Proxy: `app/api/documents/[id]/versions/[versionId]/mark-safe/route.ts`, same shape as `quarantine/route.ts`.
- `lib/documents.ts`: two optional fields on `VersionRisk`; `awaitingReview` also needs `injection_reviewed_at` to be empty.
- `components/documents/risk-actions.tsx`: texts, the new action, the label for incomplete versions. "Mark as safe" is shown only when the reply contains `injection_reviewed_at`, even as null.
- `components/upload/upload-report.tsx`: keep the two fields from the list and polling replies.
- `components/upload/check-list.tsx`: the `incomplete` state and a fallback for unknown states.
- No new dependency.
- Order: 001 can ship alone and fixes the confusing button; 002 needs the backend.
- These files hold uncommitted work of spec 011; start after it is committed.
