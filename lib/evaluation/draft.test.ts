import { describe, expect, it } from "vitest";

import { type DraftForm, draftProblem, toEdit } from "./draft";

const form = (part: Partial<DraftForm> = {}): DraftForm => ({
  type: "fact",
  question: " How often? ",
  answer: " Yearly ",
  evidence: [{ doc: " RC-1 ", phrases: "12 months\n\n yearly ", grade: 2, row: true }],
  ...part,
});

describe("FR-WEBEVAL-11 draft rule", () => {
  it("an answerable question needs an answer and named evidence", () => {
    expect(draftProblem(form())).toBeNull();
    expect(draftProblem(form({ question: " " }))).toMatch(/question/);
    expect(draftProblem(form({ answer: " " }))).toMatch(/answer/);
    expect(draftProblem(form({ evidence: [] }))).toMatch(/document/);
    expect(
      draftProblem(form({ evidence: [{ doc: " ", phrases: "", grade: 3, row: false }] })),
    ).toMatch(/evidence/);
  });

  it("keeps grade and row, one required phrase per line", () => {
    expect(toEdit(form())).toEqual({
      type: "fact",
      question: "How often?",
      answer: "Yearly",
      evidence: [{ doc: "RC-1", all: ["12 months", "yearly"], grade: 2, row: true }],
    });
  });

  it("an unanswerable question is sent without answer and evidence", () => {
    const f = form({ type: "unanswerable" });
    expect(draftProblem(f)).toBeNull();
    expect(toEdit(f)).toMatchObject({ answer: null, evidence: [] });
  });
});
