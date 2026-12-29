import { describe, expect, it } from "vitest";

import { toMarkdown } from "./export";
import { emptyFlow } from "./flow";

const at = new Date("2026-12-24T10:05:00Z");

describe("AC-WEBCON-04 conversation export", () => {
  it("writes questions and answers, with what is missing or in doubt", () => {
    const text = toMarkdown(
      [
        {
          question: "Leave\n days?",
          flow: { ...emptyFlow(), answerText: "24 days.", finished: true, outcome: "partial" },
        },
        { question: "Cut off?", flow: { ...emptyFlow(), answerText: "It is" } },
        { question: "Down?", flow: { ...emptyFlow(), error: "Model unavailable" } },
      ],
      at,
    );
    expect(text).toBe(
      [
        "# Conversation",
        "Exported 2026-12-24 10:05 UTC",
        "## Leave days?",
        "24 days.",
        "_Partly answered from the documents._",
        "## Cut off?",
        "It is",
        "_This answer was interrupted._",
        "## Down?",
        "Model unavailable\n",
      ].join("\n\n"),
    );
  });

  it("leaves the passages behind an answer out", () => {
    const flow = { ...emptyFlow(), answerText: "Yes.", finished: true };
    flow.l1Search = { status: "done", data: { hits: [{ title: "Secret", snippet: "salary" }] } };
    expect(toMarkdown([{ question: "Q", flow }], at)).not.toMatch(/Secret|salary/);
  });
});
