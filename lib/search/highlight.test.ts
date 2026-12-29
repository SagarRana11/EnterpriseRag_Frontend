import { describe, expect, it } from "vitest";

import { highlight } from "./highlight";

const hits = (text: string, query: string) =>
  highlight(text, query)
    .filter((s) => s.hit)
    .map((s) => s.text);

describe("highlight", () => {
  it.each([
    ["Annual leave is 24 days.", "annual leave", ["Annual", "leave"]],
    ["Cleave the leaves; leave now.", "leave", ["leave"]],
    ["The policy for staff", "what is the policy for", ["policy"]],
    ["Cost is $5 (net)", "(net) $5", ["net"]],
    ["Congé annuel", "congé", ["Congé"]],
    ["No words", "", []],
  ])("%j with %j", (text, query, expected) => {
    expect(hits(text, query)).toEqual(expected);
  });

  it("never loses or changes text", () => {
    const text = "Leave. leave\n\nLEAVE policy";
    expect(
      highlight(text, "leave policy")
        .map((s) => s.text)
        .join(""),
    ).toBe(text);
  });
});
