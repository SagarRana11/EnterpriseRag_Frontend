# Plan: Answer feedback (WEBFB)

Status: Approved (D-0178)

- Proxy: `app/api/conversations/[id]/messages/[messageId]/feedback/route.ts` (PUT), using `forwardJson` and `UUID` from `lib/access/proxy.ts`.
- Component: `components/orchestration/answer-feedback.tsx`, rendered in the actions row of `Exchange` (`orchestration-page.tsx:374`). `Exchange` needs the conversation id as a prop.
- Icons: add thumbs up and thumbs down paths to `components/ui/icons.tsx` (no new icon set, design-system.md).
- No new dependency.
- `orchestration-page.tsx` and `components/ui/icons.tsx` hold uncommitted owner work; start after it is committed.
