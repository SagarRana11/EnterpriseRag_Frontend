# Learnings (frontend)

Format as [RAG_PROJ LEARNINGS](../../backend/.project/LEARNINGS.md); IDs share its sequence. Never delete entries.

### L-0020 Streamed route handlers have no body cap; a proxy.ts would add 10 MB

Date: 2026-12-09 Area: library:next
What happened: the 50 MB upload proxy streams `request.body` in an App Router route handler, which Next.js does not size-limit. `proxyClientMaxBodySize` (default 10 MB) applies only once a `proxy.ts`/middleware file exists.
Lesson: if a proxy.ts or middleware is added, raise its body limit to at least 50 MB or uploads break; streaming a request body with fetch also needs `duplex: "half"`.
Refs: lib/upload/proxy.ts, spec 006

### L-0015 Validate redirect targets with the URL parser, not string checks

Date: 2026-12-07 Area: security:frontend
What happened: `returnTo` checks rejected `//` and `\\` but `"/\t/evil.example"` passed; URL parsing strips tab/CR/LF and resolves it to evil.example (open redirect, caught by Evaluator).
Lesson: resolve with `new URL(value, base)` and compare origins; also reject control characters and whitespace. Keep these cases in the test table.
Refs: lib/auth/return-to.ts, spec 004

Date: 2026-12-30 Area: reviews:testing
What happened: every component test passed, but in the browser an open dialog vanished: the same list was rendered in two places, and it moved when the text arrived. The fake backend answers at once, so no test saw the moment in between.
Lesson: when a component can move between two branches, keep it in one or hold it back until the branch is settled, and test with one answer held back.
Refs: components/reviews/review-detail.tsx, spec 017

Date: 2026-12-30 Area: reviews:wording
What happened: the dialog said that accepting uncertain detections treats them "as they are labelled now". The backend keeps the strictest treatment for those nobody corrected (FR-PII-11). Seen only because an accepted exception left the value masked in the browser.
Lesson: text that says what a decision does is checked against the result in a real run, not against the name of the endpoint.
Refs: components/reviews/request-list.tsx, backend spec 023
