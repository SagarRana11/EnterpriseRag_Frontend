# Learnings (frontend)

Format as [RAG_PROJ LEARNINGS](../../RAG_PROJ/.project/LEARNINGS.md); IDs share its sequence. Never delete entries.

### L-0015 Validate redirect targets with the URL parser, not string checks

Date: 2026-12-07 Area: security:frontend
What happened: `returnTo` checks rejected `//` and `\\` but `"/\t/evil.example"` passed; URL parsing strips tab/CR/LF and resolves it to evil.example (open redirect, caught by Evaluator).
Lesson: resolve with `new URL(value, base)` and compare origins; also reject control characters and whitespace. Keep these cases in the test table.
Refs: lib/auth/return-to.ts, spec 004
