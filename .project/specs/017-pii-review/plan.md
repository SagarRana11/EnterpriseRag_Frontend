# Plan: Review of personal data (WEBPII)

Status: Approved (D-0228)

Follows the owner's answers in [spec.md](spec.md) (D-0226).

## Order

B1 makes the documents page safe for the switch, B2 is the review itself, B3 requests and lists, B4 the Super Admin area. `PII_REVIEW_ENABLED` can go on for a trial after B3; policies then have their start values, and only the API can change them until B4.

## Proxy and lib

- `app/api/privacy/[...path]/route.ts` with `privacyTarget()` in `lib/privacy/proxy.ts` (pattern: `lib/evaluation/proxy.ts`). Methods GET, POST, PUT, PATCH, DELETE.
- `forwardJson` (`lib/access/proxy.ts`) uses the 5 s default. Bulk approval and re-evaluation work through up to 100 documents and need longer; the value is TBD - Requires confirmation (measure).
- `no-store` is set in the privacy route, not in the shared `relay`.
- `lib/privacy/types.ts` from backend `privacy/schemas.py`; `lib/privacy/labels.ts` for words (types, labels, actions, states, audit kinds), with the raw name as fallback.
- `lib/privacy/positions.ts`: code points to UTF-16 and back, and the check of a selection.

## Documents page

- `lib/access/tags.ts`: `AccessTags` gets an optional category, or a value beside it; `tagsReady` takes it into account.
- `components/access/destination.tsx`, `components/documents/add-documents.tsx`: category select. The one-line form names the category as well.
- `components/documents/use-documents.ts:178` (form field `category`), `components/documents/use-drive.ts:120`, `components/drive/drive-picker.tsx:138` (`category_id`).
- `components/documents/documents-page.tsx:112`: a drop inside a department no longer uploads at once.
- `lib/upload/stage.ts`: status `awaiting_review`, `review` in `Progress`; `components/documents/document-detail.tsx:53`: no `/parsed` request while waiting.
- `components/documents/risk-actions.tsx`: text of "approve" and the notice afterwards.
- `awaitingReview()` in `lib/documents.ts` is about the injection flag; rename it so the two are not confused.

## Pages

- `/reviews`: list, and `/reviews?open={id}` for one review (pattern of `/documents`).
- `/privacy` with `<Tabs>`: Overview, Policies, Categories, Outdated documents, Audit log. Super Admin only.
- `components/nav.ts`: "Reviews" (`upload`) and "Personal data" (`super`).
- Components: `components/reviews/{reviews-page,review-table,review-detail,review-text,group-list,correction-menu,request-dialog,request-list}.tsx`; `components/privacy/{privacy-page,overview,policy-editor,categories,outdated,audit-log}.tsx`.
- No chart library and no other new dependency.

## Risks

- One element can be a sheet with tens of thousands of values; the backend cuts it into parts of 60 lines or 12,000 characters. Only loaded parts are rendered.
- The first page of a very large review takes 1.3 to 2.5 s after a restart (backend TD-0090 (1)): show a loading state, keep the 5 s limit for reading.
- Titles stay unmasked in the documents list until approval (TD-0090 (6)); known, not hidden by the frontend.
