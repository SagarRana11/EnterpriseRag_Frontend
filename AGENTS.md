<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Design

Every UI change follows [.project/design-system.md](.project/design-system.md). Read it before you write or change a screen, a component or CSS. In short:

- Build from `components/ui` (`ui.module.css`, `Composer`, `Dialog`, `Icon`, `FileGlyph`) before writing new CSS.
- Colours come only from the tokens in `app/globals.css`, defined for light and dark.
- Yellow (`--marker`) marks evidence, and detections in the text of a review (D-0226). Nothing else. Green (`--pine`) marks actions.
- No emoji, no `window.prompt`, `confirm` or `alert`, no new font or icon set.
- Add new pages to `components/nav.ts` with who may see them.

`lib/ui/design.test.ts` enforces the checkable rules. Do not weaken it to make a screen pass.
