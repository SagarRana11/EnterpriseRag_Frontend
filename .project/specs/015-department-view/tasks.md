# Tasks: One department at a time (WEBDEPT)

- [~] WebDept/department-view/001 Department list, destination and add dialog
  - Covers: FR-WEBDEPT-01..05, AC-WEBDEPT-01..04
  - Output: components/access/{department-view,destination,use-department-view}, components/ui/tabs.tsx, components/drive/{add-from-drive,drive-admin,drive-picker,drive-imports}.tsx, components/upload/{upload-report,document-card}.tsx, lib/access/department-view.ts, tests
  - Verify: make verify
  - Evidence: 2026-12-29. Every part of make verify passes. Looked at with made-up data at 1440, 1024 and 390 px; no sideways scroll. Pending: owner approval, Evaluator.
