# Spec: Review of personal data

Feature code: WEBPII
Status: Approved
Approved by: sagar rana, 2026-12-30 (D-0228)
Related ADRs: - (backend ADR-0013)

## Objective

Give uploaders and admins the pages to check what happened to personal data in a document and to approve it, and give Super Admins the policies, the overview and the audit log. Without them backend spec 023 cannot be switched on: `PII_REVIEW_ENABLED` stays off until these pages exist (backend spec 023, Dependencies).

Source: bridge report `Rag/bridge/reports/2026-12-30-3c9b81f..bca18fa.md`. The backend part was read from an uncommitted working tree on 2026-12-30 and is now committed (backend `42f6737`). Task 001 checks the contract again.

## Backend contract

Shapes: `backend/backend/app/modules/privacy/schemas.py`. Routes: `privacy/api.py`. Paths below start with `/privacy`.

| Route                                                                                    | Who                                           | Notes                                                                                                                            |
| ---------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET /reviews?state=&mine=&overdue=`                                                     | uploader (own), deciding admins               | `ReviewSummary[]`, newest first, no paging; without `state` only open ones                                                       |
| `GET /reviews/{id}`                                                                      | same                                          | `ReviewDetail` with requests, corrections, earlier exceptions, `error`                                                           |
| `GET /reviews/{id}/elements?offset=&limit=`                                              | same; after release admins only (403)         | `PartsPage`, limit 1 to 100, default 30; 409 while evaluating or when the copy cannot be read; 404 once rejected                 |
| `GET /reviews/{id}/groups?entity=&label=&action=&uncertain=&offset=&limit=`              | same                                          | `GroupsPage`, limit 1 to 200, default 50; uncertain ones first                                                                   |
| `POST /reviews/{id}/corrections`                                                         | uploader, deciding admins                     | one of `group`, `detection`, `unit`, and either `wrong` or `label`; returns `{revision}`                                         |
| `POST /reviews/{id}/marks`                                                               | same                                          | `{revision, at, start, end, entity}`                                                                                             |
| `DELETE /reviews/{id}/corrections/{correction_id}`                                       | who made it (403)                             | also takes back a mark                                                                                                           |
| `PUT /reviews/{id}/category`                                                             | uploader, deciding admins                     | `{revision, category_id}`; the review is evaluated again                                                                         |
| `POST /reviews/{id}/evaluate`                                                            | same                                          | 409 while an evaluation runs                                                                                                     |
| `POST /reviews/{id}/requests`, `DELETE …/{request_id}`                                   | same; withdraw: who asked                     | `exception` (reason, type, label, action) or `manual_review` (reason of 3 to 1000 characters); 201 `{id}`; 422 for a locked type |
| `POST /reviews/{id}/requests/{request_id}/decide`                                        | Dept Admin of every department, Super Admin   | `{accept, revision, reason?}`; 403 for an own request while someone else could decide                                            |
| `POST /reviews/{id}/approve`                                                             | uploader; Dept Admin when overdue or orphaned | `{revision}`; 202 `releasing`; 409 for an old revision or an open request                                                        |
| `POST /reviews/{id}/reject`                                                              | uploader, deciding admins                     | `{reason?}`; 409 while the upload is still being finished                                                                        |
| `POST /reviews/bulk-approve`                                                             | as approve                                    | 1 to 100 `{review_id, revision}`; one result each: `approved`, `conflict`, `forbidden`, `not_found`                              |
| `GET /categories`                                                                        | everyone signed in                            | includes disabled ones                                                                                                           |
| `POST /categories`, `PATCH /categories/{id}`                                             | Super Admin                                   | 409 for a name in use; 422 for General                                                                                           |
| `GET /policies/{level}?category_id=&version=`, `GET …/versions`, `PUT /policies/{level}` | Super Admin                                   | levels `platform`, `organisation`, `category`; `PUT` names `base_version`, 409 when another was saved, 422 with the reason       |
| `GET /overview`, `GET /audit`, `GET /re-evaluations`, `POST /re-evaluations`             | Super Admin                                   | audit pages by `cursor`; at most 100 documents per call; 409 when the review step is off                                         |

Changed in `ingestion` (`ingestion/api.py`, `ingestion/schemas.py`):

- `POST /documents` takes the form field `category`; `POST /connectors/gdrive/folders` and `/import` take `category_id`. Missing: 422 "category is required" when the review step is on (`api.py:130`). Unknown or disabled: 422.
- `VersionOut.status` can be `awaiting_review`; `VersionOut.review` is `{review_id, state}` or null; `DocumentOut` and `GdriveFolderOut` have `category_id` (null means General).
- Releasing a quarantined version leads to `awaiting_review`, not to `ready` (`ingestion/service.py`, `decide_quarantine`).

## Scope

The category when adding documents, the new states in the documents list, a page of waiting reviews, the review of one document, and an area for Super Admins.

## Functional requirements

Everywhere

- FR-WEBPII-01: One proxy for the routes above through an allowlist with UUID guards. It passes on only the listed query parameters, repeated `state` and `kind` included, and answers with `Cache-Control: no-store`: the backend sets that header (`privacy/api.py:86`) and `relay` drops it today.
- FR-WEBPII-02: Values, selected text and reasons are never written to the address, to browser storage or to a log.
- FR-WEBPII-03: Which buttons show follows `can_edit`, `can_decide` and `can_approve`; the page has no rules of its own. A 403 to an action is still an expected answer and is explained (TD-0090 (8) in the backend; BR-PII-04).

Adding documents

- FR-WEBPII-04: Adding from the computer, importing from Drive and syncing a folder ask for a category and send it. Only enabled categories are offered. Asked only while the review step is on (D-0226). (FR-PII-22)
- FR-WEBPII-05: A file dropped inside a department is not sent without a category. The add dialog opens with the files held (D-0226). This changes FR-WEBDOCS-04.
- FR-WEBPII-06: With a backend that has no `/privacy/categories` (404), adding works as today without a category.
- FR-WEBPII-07: Synced folders show their category; null reads "General".

Documents list and open document

- FR-WEBPII-08: `awaiting_review` is no longer shown as "Parsing…". By `review.state`: `evaluating` "Checking personal data…", `admin_decision` "Waiting for an admin", `uploader_review` "Waiting for approval", `releasing` "Approved, being released…". Only `evaluating` and `releasing` keep the list polling. When an earlier version is indexed, the row says that this one stays searchable.
- FR-WEBPII-09: The open document says that the text shows after approval, in place of "Parsed output unavailable.", and does not request `/parsed` while it waits.
- FR-WEBPII-10: "Open review" shows only for reviews the caller gets from `GET /privacy/reviews`; other readers get the state without a link.
- FR-WEBPII-11: The quarantine dialog no longer promises that an approved document appears in search at once; when the answer has the status `awaiting_review`, the page says that the review of personal data comes next.

Waiting reviews

- FR-WEBPII-12: A list of reviews with title, department, category, state, number of detections and of uncertain ones, open requests, waiting time and "Overdue"; filters "Mine", "Needs my decision" (`can_decide`), "Ready to approve" (`can_approve`) and "Overdue".
- FR-WEBPII-13: Several reviews with `can_approve` can be approved together, each with the revision shown and at most 100 per call. The dialog says how many of them the person never opened (D-0226). The result is shown per document; the ones that failed stay selected with the reason. (FR-PII-23)

One review

- FR-WEBPII-14: The text part by part with title and file name first, each detection highlighted, and its value, replacement, type, label, confidence, reason and deciding level. Pages load as the person goes on. The person can also read the text as it will be released (`sanitized`). (FR-PII-14)
- FR-WEBPII-15: A list of groups, uncertain first, filtered by type, label, action and uncertainty; choosing one goes to its first place in the text.
- FR-WEBPII-16: For a group, one place or a whole table column: "Not personal data" or another label. The answer to a locked type says that an admin decides. (FR-PII-15, FR-PII-16)
- FR-WEBPII-17: Selected text can be marked as personal data with a type. A selection over two cells or paragraphs, or with fewer than two letters or digits, is refused before sending. (FR-PII-32, `privacy/views.py:40`)
- FR-WEBPII-18: Positions count characters as Python does (code points), while JavaScript counts UTF-16 units. Highlights and marks convert between them, and a mark adds the `offset` of its part.
- FR-WEBPII-19: The caller can take back their own corrections and marks, change the category (the result is computed again), ask for an exception or a manual review with a reason, and withdraw their own request.
- FR-WEBPII-20: Every change sends the revision shown and then loads text and groups again. Group numbers are not kept from one revision to the next; a page whose `revision` differs from the others is loaded again.
- FR-WEBPII-21: A 409 loads the review again, keeps the place in the text, and says what changed. Nothing is sent again on its own.
- FR-WEBPII-22: While `evaluating` or `releasing` the page waits and updates by itself. `error` is shown. When a waiting review's text answers 409, "Check again" (`/evaluate`) is offered.
- FR-WEBPII-23: Someone who may decide sees each open request with its reason and accepts or refuses it, with an optional reason. Earlier exceptions of a re-evaluated document are shown as not applied. (FR-PII-17, FR-PII-27)
- FR-WEBPII-24: Approve is possible only with `can_approve`; the dialog says that exactly this text becomes searchable. When the caller is not the uploader (`owner_id`), it says that they approve in the uploader's place. Reject asks first and says that the review copy is deleted and the original is kept.

Super Admin area

- FR-WEBPII-25: Policy editor for platform, organisation and each category: action per type and label, locked types visible and not weaker than their lock, `partial` not offered for types without it (`EntityInfo.partial`), earlier versions readable. General shows that it has no rules. A 409 on saving keeps the person's changes and shows that a newer version exists.
- FR-WEBPII-26: When `cloud_providers` is not empty, the editor says that kept values are sent to them. (D-0217)
- FR-WEBPII-27: Saving says beforehand that waiting reviews may be checked again and indexed documents may be listed as outdated. (FR-PII-21, FR-PII-26)
- FR-WEBPII-28: Categories: add, rename, disable; General stays.
- FR-WEBPII-29: Overview: counts by type, category and department, share marked wrong, missed marks, waiting, overdue, outdated; ids are shown by name.
- FR-WEBPII-30: Outdated documents with their reason and changed types; chosen ones are checked again, with one result each. (FR-PII-27)
- FR-WEBPII-31: Audit log with filters by kind, document and person, and "Show more" by cursor. An unknown kind is shown as sent.

## Business rules

- BR-WEBPII-01: "Indexed" stays the only status that means searchable (BR-WEBUPLOAD-03).
- BR-WEBPII-02: The page never says that no personal data is left, only that none was found: detection misses some (backend TD-0090 (2), TD-0059).

## Acceptance criteria

- AC-WEBPII-01: Upload, drop, Drive import and Drive folder send a category; none of them ends in "category is required".
- AC-WEBPII-02: With the older backend every existing test of the documents page passes, and no category is asked.
- AC-WEBPII-03: A document in `awaiting_review` never reads "Parsing…", "Still processing" or "Parsed output unavailable.", and the list stops polling for it once it waits for a person.
- AC-WEBPII-04: A reader who is not a reviewer sees no link to the review.
- AC-WEBPII-05: With an emoji before a name, the highlight covers exactly the name, and a mark sends the positions the backend expects, also in a part with `offset` above 0.
- AC-WEBPII-06: An approval of an old revision shows the new result and sends nothing more by itself.
- AC-WEBPII-07: A 403 on deciding or approving although the button was there shows a clear reason and leaves the page usable.
- AC-WEBPII-08: Bulk approval with one conflict reports the others as approved and names the one that failed.
- AC-WEBPII-09: Someone who is not a Super Admin sees no policy, overview or audit link, and no request for them is made.
- AC-WEBPII-10: Privacy answers of the proxy carry `Cache-Control: no-store`; paths outside the allowlist give 404; no token gives 401.
- AC-WEBPII-11: A review with thousands of table rows scrolls without loading every part at once.
- AC-WEBPII-12: `make verify` passes; every screen is checked at 1440, 1024 and 390 px in both themes.

## Out of scope

- The original page beside the text, redacted copies in the original format, email notices (backend spec 023, Non-scope).
- Uploading a new version of a document: there is no page for it today.
- Changing the category outside a review, or that of a synced folder: the backend has no route.
- `POST /documents/encrypt-originals`: a one-off for whoever runs the server (D-0226).

## Backend gaps

Nothing here is changed by the frontend; the owner routes them.

1. Closed: `ReviewDetail.types` lists the types with `partial` and `locked` for everyone who can open the review (backend `privacy/schemas.py:210`).
2. Closed by backend task 016: people carry their email (`owner_email`, `people`).
3. Closed by backend task 016: a group and a detection name their correction (`correction_id`).
4. Closed by backend task 016: `GET /privacy/settings` says whether the review step is on. The list also says which reviews the person opened (`viewed`).
5. Closed: `POST …/evaluate` opens a version again after its evaluation failed for good (backend `privacy/service.py`, `reopen`).
6. `can_approve` and `can_decide` can be true although the action is refused (TD-0090 (8); own requests, `privacy/service.py:1238`).
7. Conflicts have only a sentence, no code, so the page tells them apart by loading the review again.

## Decided by the owner (D-0226)

1. Reviews have an own menu item, "Reviews", for everyone who may upload.
2. One review shows the original text with highlights and a switch to the released text.
3. A file dropped inside a department is held in the add dialog until a category is chosen, while the review step is on. This changes FR-WEBDOCS-04.
4. Detections are marked with the marker yellow. This is an exception to "yellow is for evidence only" (D-0144), for the review text only. Uncertain detections also carry a word or sign, never colour alone.
5. Documents nobody opened may be approved in bulk; the dialog says how many of them were never opened.
6. The category is asked only while the review step is on.
7. Encrypting stored originals stays a server task without a button.
8. Backend gaps 1 to 3 are closed before the review page is built, and 4 because decision 6 needs it. All four are closed.
