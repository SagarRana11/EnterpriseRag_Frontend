# Spec: One Documents page (Upload and Google Drive merged)

Feature code: WEBDOCS
Status: Approved
Approved by: sagar rana, 2026-12-29; option B chosen from the [mockups](https://claude.ai/artifact/5CxRRPKJxDMCHps2caFdgE) (owner's account)
Related ADRs: -

## Problem

- Upload and Google Drive do the same job (bring files into a department and follow them) on two pages, with two lists of the same documents.
- On `/drive` the department list keeps its width while a file's processing steps and original are open, so both are squeezed.

## Scope

A new `/documents` page replaces `/upload` and `/drive`. Extends spec 015 and replaces the page layout of specs 005 and 006; their API calls, checks, risk actions and polling limits stay. No backend change, no new dependency.

## Approaches

| Option                                                                           | Trade-off                                                                              |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A. Department menu in the heading, drop box always visible                       | More width, but switching department takes an extra click and the counts are hidden    |
| **B. Department list that folds while a document is open (chosen by the owner)** | Keeps the list and its counts; gives slightly less width than A                        |
| C. Departments in a row, document over the full screen                           | Most width, but the row wraps as departments grow and the add cards push the list down |

## Functional requirements

- FR-WEBDOCS-01: one menu item, "Documents", for everyone who may upload. `/upload` and `/drive` redirect to `/documents`; the `gdrive` result of Google sign-in is carried over.
- FR-WEBDOCS-02: one table lists the documents of the open department, from both sources: name with its source (Google Drive or Upload) and last update under it, status, department and access, and the actions Open and Delete. Status uses the wording of `stageOf`, so only "Indexed" means searchable. Files still uploading, waiting in Drive, skipped or failed stand on top with their reason. Below 640 px each row is a block, so nothing is hidden behind scrolling. This replaces the "Recent imports" tab.
- FR-WEBDOCS-03: "Add to {department}" opens one dialog with three choices: From computer, From Google Drive (copy once), Sync a Drive folder. The destination and who can read it stand in the dialog and can be changed there.
- FR-WEBDOCS-04: files can be dropped anywhere on the page. Inside a department they are added to it at once, with that department's default classification. With all departments open, the dialog opens with the files held until a department is chosen.
- FR-WEBDOCS-05: Open replaces the table with the document: processing steps on the left, the original on the right. The department list folds to a strip of initials, each with its full name as label and tooltip; a button unfolds it. Choosing a department there closes the document and shows that department's list.
- FR-WEBDOCS-06: a document can be opened while it is processed. The checks update by themselves. The original shows once the malware check has passed; parsed content and chunks show once every check is over (D-0208). People who may not read the original (D-0129) see the steps at full width.
- FR-WEBDOCS-07: the open document is in the address (`/documents?open={id}`), so Back returns to the list and a reload keeps it. An unknown or forbidden id shows a message and a way back.
- FR-WEBDOCS-08: Drive choices, the "Synced folders" tab and the connected account are for Super Admins only, as today. The account, Connect, Reconnect and Disconnect are in "Synced folders". With no account connected, the Drive choices in the dialog offer Connect.
- FR-WEBDOCS-09: risk notices and their actions (specs 011 and 014) show in the open document; the table marks a document that needs review through its status.

## Non-goals

- Telling a synced file from one imported by hand: the backend records both as Google Drive, so the "Synced folder" label in the mockup is left out.
- Search, sorting or paging in the table; selecting several documents.

## Edge cases

- Below 1100 px the department list is a row above the content, and hidden while a document is open. Steps and original stack.
- A department the caller may only read offers no adding, and a drop there says why.
- A Drive import with no known department is counted inside a department and listed under "All departments" (FR-WEBDEPT-05).

## Acceptance criteria

- AC-WEBDOCS-01: files added from the computer and from Drive appear in the same table.
- AC-WEBDOCS-02: at 1440 px an open document from either source has at least 1050 px for steps and original (about 900 px on `/drive` today).
- AC-WEBDOCS-03: a Dept Admin sees no Drive choice, account or synced folders, and no Drive connector request is made.
- AC-WEBDOCS-04: `/drive?gdrive=connected` ends on `/documents` with "Google Drive connected."
- AC-WEBDOCS-05: a drop with all departments open sends nothing until a department is chosen.
- AC-WEBDOCS-06: the original is not requested before the malware check has passed.
- AC-WEBDOCS-07: the existing behaviour tests of both pages pass on the new page, or are listed here with the reason they changed. `make verify` passes.

## Tests that changed (AC-WEBDOCS-07)

- "View parsed output" and its button are gone: opening a document shows it. The folded check summary on a card is gone too: checks stand in the open document.
- One list is polled, so "polls only the pending documents" became "stops asking once every document is settled".
- `/drive` said "Admins only."; the merged page hides the Drive parts instead (AC-WEBDOCS-03).
- With all departments open, a dropped file is held in the dialog instead of failing with "Choose at least one department first."
