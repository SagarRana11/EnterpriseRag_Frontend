# Spec: One department at a time (Upload and Google Drive)

Feature code: WEBDEPT
Status: Draft
Requested by: owner instruction 2026-12-29 (D-0202); built on that instruction, the details wait for the owner's approval
Related ADRs: -

The page itself is now `/documents`: see [spec 016](../016-documents-page/spec.md) (D-0209).

## Problem

One row of department checkboxes was both a filter and the destination of new files, lists did not say which department they showed, and nothing explained what a synced folder does.

## Scope

`/upload` and `/drive`. No backend change.

## Functional requirements

- FR-WEBDEPT-01: a list of the caller's departments with document counts, and "All departments". The open one is named in the page heading, and only its documents, synced folders and imports are shown. It is kept in `sessionStorage` (the id only) and shared by both pages. Replaces the filtering by ticked departments on `/upload`.
- FR-WEBDEPT-02: inside a department, new files go to it. The destination and who can read it stand next to the control that adds the files, and can be changed there. With all departments open, the caller chooses the departments first.
- FR-WEBDEPT-03: "Add from Drive" opens a dialog with two choices, each explained: import files once, or keep a folder in sync. Its button names the number of files or the folder, and the departments.
- FR-WEBDEPT-04: a synced folder says where its new files go; a document says its departments when the page heading does not already.
- FR-WEBDEPT-05: an import whose department is not known (waiting or failed, after a reload) is counted inside a department and listed under "All departments".

## Acceptance criteria

- AC-WEBDEPT-01: an open department shows only its own documents and folders.
- AC-WEBDEPT-02: a file added inside a department is sent with that department.
- AC-WEBDEPT-03: an import that cannot be placed is counted, not hidden.
- AC-WEBDEPT-04: a department the caller may only read offers no upload.
