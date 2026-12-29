import { describe, expect, it } from "vitest";

import { compactTables, excerpt } from "./excerpt";

const filler = "Nothing relevant is written here. ".repeat(40);

describe("excerpt", () => {
  it("returns a short passage whole", () => {
    expect(excerpt("Short text.", "text", 600)).toEqual({
      text: "Short text.",
      before: false,
      after: false,
    });
  });

  it("opens at a match beyond the clamp, from the start of its sentence", () => {
    const e = excerpt(`${filler}Loans are charged off at 120 days. ${filler}`, "charged off", 600);
    expect(e.text.startsWith("Loans are charged off at 120 days.")).toBe(true);
    expect(e.text.length).toBe(600);
    expect([e.before, e.after]).toEqual([true, true]);
  });

  it("prefers the part with the most different words over a repeated one", () => {
    const text = `loan loan loan loan. ${filler}A closed loan is charged at 120 days. ${filler}`;
    expect(excerpt(text, "closed loan charged", 300).text).toContain("120 days");
  });

  it("starts at the beginning when nothing matches or the beginning is as good", () => {
    expect(excerpt(filler, "absent", 100).before).toBe(false);
    expect(excerpt(`leave ${filler} leave`, "leave", 100).before).toBe(false);
  });

  it("reaches a match at the very end", () => {
    const e = excerpt(`${filler}final answer`, "answer", 200);
    expect(e.text.endsWith("final answer")).toBe(true);
    expect(e.after).toBe(false);
  });
});

describe("compactTables", () => {
  it("removes padding from table rows only", () => {
    expect(compactTables("a    b\n| x      | y   |\n|--------|-----|")).toBe(
      "a    b\n| x | y |\n|---|---|",
    );
  });
});
