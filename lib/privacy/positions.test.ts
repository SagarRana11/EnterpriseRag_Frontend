import { describe, expect, it } from "vitest";

import { segments, selectionProblem, toPoints } from "./positions";
import type { Detection } from "./types";

const found = (start: number, end: number) => ({ id: start, start, end }) as Detection;

describe("AC-WEBPII-05 positions in code points", () => {
  it("covers exactly the name behind an emoji", () => {
    const text = "Hi \u{1F600}\u{1F600} Asha Rao!";
    const parts = segments(text, [found(6, 14)]);
    expect(parts.map((p) => p.text)).toEqual(["Hi \u{1F600}\u{1F600} ", "Asha Rao", "!"]);
    expect(parts[1].detection?.id).toBe(6);
  });

  it("counts a selection back to code points", () => {
    const text = "Hi \u{1F600}\u{1F600} Asha Rao!";
    expect(toPoints(text, text.indexOf("Asha"))).toBe(6);
    expect(toPoints(text, text.indexOf("!"))).toBe(14);
  });

  it("loses no text when detections touch or overlap", () => {
    const text = "Asha Rao 98765";
    for (const list of [
      [found(0, 8), found(8, 14)],
      [found(0, 8), found(5, 14)],
      [found(0, 14), found(5, 8)],
      [found(9, 14), found(0, 8)],
    ])
      expect(
        segments(text, list)
          .map((p) => p.text)
          .join(""),
      ).toBe(text);
  });
});

describe("FR-WEBPII-17 what can be marked", () => {
  it.each([
    ["A", "two letters"],
    [" - ", "two letters"],
    ["Asha | Rao", "one table cell"],
    ["Asha\n\nRao", "one paragraph"],
  ])("refuses %j", (value, reason) => expect(selectionProblem(value)).toContain(reason));

  it.each(["Asha Rao", " Al ", "Asha\nRao", "अशा"])("accepts %j", (value) =>
    expect(selectionProblem(value)).toBeNull(),
  );
});
