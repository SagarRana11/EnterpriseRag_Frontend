import { describe, expect, it } from "vitest";

import { handOff, takeHandOff } from "./handoff";

describe("question hand-off between pages", () => {
  it("is taken once, only by its target, trimmed", () => {
    handOff("search", "  leave policy ");
    expect(takeHandOff("ask")).toBeNull();
    expect(takeHandOff("search")).toEqual({ text: "leave policy" });
    expect(takeHandOff("search")).toBeNull();
  });

  it("ignores blank text and drops an older question", () => {
    handOff("ask", "old");
    handOff("ask", "   ");
    expect(takeHandOff("ask")).toBeNull();
  });
});
