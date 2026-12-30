# Design system (frontend)

Every screen in this repo follows this guide. Read it before adding or changing UI.
Screens: [design canvas](https://claude.ai/artifact/GvLLP5YZSCc9o28WDLLVQ6) (owner's account).
Enforced by `lib/ui/design.test.ts`, which runs in `make verify` and CI.

## Idea

A calm, neutral workspace where the evidence stands out. Two colours carry meaning:

- **Pine** is for action: primary buttons, the current page, links, focus, a finished step.
- **Marker** (highlighter yellow) is for evidence only: matched words in a passage, passages an
  answer cited, the edge of a source card. One exception (D-0226): personal data found in the text
  of a review. Never decorate with it, and never use it for a warning.

Everything else is neutral. Status uses `ok`, `warn` and `bad`, always with a word beside the colour.

## Tokens (`app/globals.css`)

Component CSS never contains a raw colour. Use a token, or add one there for both themes.

| Use              | Tokens                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Grounds          | `--canvas` (behind the sheet), `--surface`, `--sunken`, `--hover`                                    |
| Lines            | `--line` (dividers), `--line-strong` (controls)                                                      |
| Text             | `--text`, `--text-2` (secondary), `--text-3` (quiet, still 4.5:1)                                    |
| Action           | `--pine`, `--pine-hover`, `--pine-soft` (selected), `--on-pine`                                      |
| Evidence         | `--marker`, `--marker-line`                                                                          |
| Status           | `--ok`, `--warn`, `--bad`, each with a `-soft` ground                                                |
| Cannot be undone | `--danger`, `--danger-hover`, `--on-danger`                                                          |
| Stored documents | `--paper`, and `--ink*` for text on it (the same in both themes)                                     |
| Depth            | `--lift` (question box), `--float` (menus, dialogs). Panels have no shadow                           |
| Corners          | `--r-s` 6px tags, `--r-m` 10px controls and panels, `--r-l` 16px the sheet, question box and dialogs |

Type is Instrument Sans (self-hosted). Use weight, size and colour for hierarchy: 600 for titles
and names, 400 to 500 for text, body at 15px, nothing under 12px except file-type tags. Use
`--mono` only for ids, code and raw output. Numbers that line up use `tabular-nums`.

## Parts (`components/ui`)

Use these before writing new CSS. Screen modules hold layout only.

| Part                                            | For                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `ui.button`                                     | The one main action of a view                                                                         |
| `ui.secondary`, `ui.ghost`                      | Other actions; `ghost` inside rows. Add `ui.small` in lists                                           |
| `ui.danger`                                     | The confirming button of an action that cannot be undone                                              |
| `ui.iconButton`                                 | Icon-only button; needs an `aria-label`                                                               |
| `ui.field` + `ui.input`                         | Label above its input or select                                                                       |
| `ui.sectionHead`, `ui.count`                    | Section title with its count and action                                                               |
| `ui.status` + `data-tone`                       | State: `ok`, `warn`, `bad`, `busy`                                                                    |
| `ui.alert`, `ui.success`, `ui.notice`           | Messages, with `role="alert"` or `role="status"`                                                      |
| `ui.empty`, `ui.skeleton`                       | Empty and loading states                                                                              |
| `<Composer>`                                    | The question box. The only place to type a question or a search                                       |
| `<Dialog>`, `<DialogActions>`                   | Every confirmation or small form. Never `window.prompt` or `confirm`                                  |
| `<Icon>`, `<FileGlyph>`                         | Icons and file types. Never emoji, never another icon set                                             |
| `<AccessPending>`                               | While permissions load or when they fail                                                              |
| `<AccessTagsPicker>`, `<DepartmentScopeSelect>` | Filing under departments; choosing departments to search                                              |
| `<DepartmentView>`                              | Pages of documents: pick a department, everything beside it belongs to it. `folded` while one is open |
| `<Destination>`                                 | Where new files go, next to the control that adds them                                                |
| `<CategorySelect>`                              | Category of new documents, while the review step is on                                                |
| `<Tabs>`                                        | Sections of one page                                                                                  |

## Layout

- Page: `<RequireSession><AppShell active><AccountHeader title description />…`. Add the page to
  `components/nav.ts` with `needs`, so people only see pages they can use.
- Padding is 1.5rem, or 1rem under 640px. Left-aligned. Reading columns stop near 54rem.
- What a page shows and where new files go are separate controls. A department choice never does both
  silently: the heading names the department, and the button that adds names it again.
- One thing opened from a list takes the list's place, with a way back that names the list. Side
  lists fold to a strip, so work that needs width gets it.
- Lists are rows divided by `--line`, not cards. Use a panel only for something that stands alone.
- Two columns when one thing explains the other: answer and steps, department and members. They
  stack on small screens, the main one first.
- Check at 1440px, 1024px and 390px, in both themes. Nothing may scroll sideways except a table in
  its own box.

## Behaviour

- Keyboard works everywhere: real buttons, links and labels, visible focus, Escape closes.
- Motion only answers an action or shows live work. `prefers-reduced-motion` is already honoured.
- Questions and searches never go in the URL. Pass them with `lib/ui/handoff.ts`.
- Confirm what cannot be undone, and say what will happen. For a permanent delete, ask for the name.

## Words

- Sentence case, plain words, no exclamation marks. Name things as users see them ("Assistant", not
  "orchestration").
- A button says what it does and keeps its name: "Archive department", then "Payments archived."
- Errors say what happened and what to do next. Empty states say how to start.

## Changing the design

Change this guide, the tokens and the canvas together, in the same piece of work. If the guard test
fails, fix the screen. Change the test only when the rule itself has changed.

## Checklist for a new screen

1. Built from `components/ui` parts and tokens; no new colour, shadow or font.
2. Loading, empty, error and no-permission states exist.
3. Looks right at three widths and in both themes.
4. Marker appears only on evidence, and on detections in the text of a review.
5. `make verify` passes.
