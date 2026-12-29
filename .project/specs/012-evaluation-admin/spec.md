# Spec: Evaluation admin

Feature code: WEBEVAL
Status: Approved
Approved by: sagar rana (2026-12-23, D-0166)
Related ADRs: -

## Objective

Give Super Admins a page to run answer-quality evaluations and read the results, and give Super Admins and Dept Admins a queue to review drafted test questions. Backend spec 017 (Evaluation). Source: bridge report `Rag/bridge/reports/2026-12-23-e062f12..3c9b81f.md`.

## Backend contract

Shapes: `backend/backend/app/modules/evaluation/schemas.py`. Routes: `evaluation/api.py`.

| Route                                                | Who                             | Notes                                                                                                              |
| ---------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /admin/eval/golden-sets`                        | Super Admin                     | `GoldenSetOut[]`, one row per version                                                                              |
| `POST /admin/eval/golden-sets`                       | Super Admin                     | multipart `file`, `name`; 201; 413 over 5 MB; 422 names the bad line                                               |
| `POST /admin/eval/runs`                              | Super Admin                     | `{golden_set, version?, departments?, label?}`; `golden_set` is the name; 202 `RunOut`; 403, 404                   |
| `GET /admin/eval/runs/{id}`                          | Super Admin                     | `RunOut`, status `pending`, `running`, `done` or `failed`                                                          |
| `GET /admin/eval/runs/{id}/results`                  | Super Admin                     | `ResultOut[]`                                                                                                      |
| `GET /admin/eval/runs/{id}/report?baseline=&format=` | Super Admin                     | `format` is `json` or `md`; shape in `evaluation/report.py:55`; at most 50 failed items                            |
| `GET /admin/eval/feedback`                           | Super Admin                     | the 100 latest thumbs-down as `{message_id, rating, updated_at}`                                                   |
| `POST /admin/eval/feedback/{message_id}/promote`     | Super Admin                     | 201 `DraftOut`; 404; 409 without a thumbs-down; each call makes a new draft                                        |
| `POST /eval/drafts/generate`                         | Super Admin, Dept Admin of dept | `{department_id, per_type?}`; types fact, paraphrase, table, unanswerable; 202 `{status: "queued"}`, no job id     |
| `GET /eval/drafts?status=`                           | Super Admin, any Dept Admin     | `DraftOut[]`, limited to the caller's departments; oldest first, at most 500                                       |
| `POST /eval/drafts/{id}/decision`                    | Super Admin, Dept Admin of dept | `{action, golden_set?, edit?}`; `golden_set` is required to approve; 422 when invalid or already decided; 403, 404 |

Metrics: `faithfulness`, `correctness`, `citation_accuracy`, `refusal`.

## Scope

One `/evaluation` page with golden sets, runs, feedback queue and draft review, and its proxies.

## Functional requirements

- FR-WEBEVAL-01: Proxies for the routes above through an allowlist with UUID guards; multipart passes through for the golden-set import.
- FR-WEBEVAL-02: `/evaluation` is in `components/nav.ts` for Super Admins and Dept Admins. A Dept Admin sees only draft review (backend FR-EVL-17).
- FR-WEBEVAL-03: Golden sets: list by name with versions and item counts; import a JSONL file under a name; show the backend's line error (FR-EVL-01).
- FR-WEBEVAL-04: Start a run: golden set, version, departments (with "All") and a label (FR-EVL-03). The page says that leaving departments out covers only the caller's own and Org-wide (D-0130).
- FR-WEBEVAL-05: Run detail: poll until `done` or `failed`; then show means by metric, a table by question type, error count, p50 and p95 latency, and failed items with reasons (FR-EVL-10, FR-EVL-11).
- FR-WEBEVAL-06: Gate: show PASS or FAIL with its reasons, the gated metrics and, against a chosen baseline, the deltas (FR-EVL-12). Show it only when the run is `done`: for an unfinished or failed run the report has no summary and still returns `passed: true` (`evaluation/report.py:62`).
- FR-WEBEVAL-07: A metric with `error` reads "Error" and one without a value reads "Not applicable"; neither is shown as 0 (`schemas.py:80`).
- FR-WEBEVAL-08: Run list, newest first (`GET /admin/eval/runs`, backend FR-EVL-21); one poll of it follows every unfinished run.
- FR-WEBEVAL-09: Feedback queue: thumbs-down answers. The question and answer open one at a time (`GET /admin/eval/feedback/{message_id}`, audited, backend FR-EVL-22), with "Make a test question". The button is disabled after use, because promoting twice makes two drafts.
- FR-WEBEVAL-10: Draft review: filter by status; edit type, question, answer and evidence; approve into a golden set chosen from `GET /eval/drafts/golden-sets` (backend FR-EVL-23) or a new one made on purpose, or reject after a confirmation. One decision at a time.
- FR-WEBEVAL-11: Before approving, the form checks the backend rule: an unanswerable question has no answer and no evidence, any other needs both (`evaluation/service.py:53`). Changing the type to unanswerable sends `answer: null` and `evidence: []`.
- FR-WEBEVAL-12: Evidence without required strings (`all: []`, normal for promoted drafts) is marked for completion before approval (D-0161).
- FR-WEBEVAL-13: Generate drafts for a department with a count per type. The page says that drafts appear when ready and offers a refresh, because the backend reports no progress.

## Acceptance criteria

- AC-WEBEVAL-01: Proxies reject a missing token, a bad id and any path outside the allowlist.
- AC-WEBEVAL-02: A Super Admin sees every section; a Dept Admin sees draft review only and triggers no `/admin/eval` request; others do not see the page.
- AC-WEBEVAL-03: A bad import shows the backend's line message; a good one shows the new version.
- AC-WEBEVAL-04: A started run is polled to the end and its report is shown; no gate verdict appears for a pending, running or failed run.
- AC-WEBEVAL-05: With a baseline, deltas and failing reasons are shown.
- AC-WEBEVAL-06: Approve sends the edits and golden set, reject sends neither; a 422 is shown on the draft.

## Out of scope

- Online scores: only a Prometheus gauge exists (D-0160).
- Reading or editing the items of a golden set: no backend route.
- Charts of runs over time.

## Backend gaps

Closed 2026-12-23 by backend spec 017 amendment (FR-EVL-21..23, D-0165): the run list, the readable feedback queue and golden-set names for Dept Admins.

Still open; the page works around them:

1. Draft generation has no status, so a failed or empty job looks the same as a slow one.
2. Backend spec 017 says a draft whose source changed is marked `stale`; `DraftOut` has no such field.
3. The report returns `passed: true` for a run that is not done; the page shows no verdict until then.

## Decisions

- One "Evaluation" page with sections; a Dept Admin sees draft review only (D-0166).
- Dept Admins see golden-set names, not items or runs (D-0165).
