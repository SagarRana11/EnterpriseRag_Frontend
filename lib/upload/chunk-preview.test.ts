import { describe, expect, it } from "vitest";

import type { ParsedDocument } from "@/components/upload/parsed-view";

import { groupIndexed, previewChunks } from "./chunk-preview";

const el = (section: string[], text: string) =>
  ({ kind: "text", text, section, page: 1 }) as ParsedDocument["elements"][number];

describe("previewChunks", () => {
  it("merges short sibling cards under their parent heading (FR-CHK-14)", () => {
    const parent = ["01 ANATOMY", "THE FIVE SYSTEMS"];
    const cards = ["Chassis", "Engine", "Drivetrain", "Suspension", "Controls"];
    const doc = {
      page_count: 1,
      elements: [
        el(parent, "THE FIVE SYSTEMS"),
        ...cards.map((c) => el([...parent, c], `${c}\n\nShort description of the ${c}.`)),
      ],
    } as unknown as ParsedDocument;

    const groups = previewChunks(doc);

    expect(groups).toHaveLength(1);
    expect(groups[0].section).toEqual(parent);
    expect(groups[0].chunks).toHaveLength(1);
  });

  it("keeps large sections apart", () => {
    const big = "word ".repeat(600);
    const doc = {
      page_count: 1,
      elements: [el(["A", "x"], big), el(["A", "y"], big)],
    } as unknown as ParsedDocument;

    expect(previewChunks(doc).map((g) => g.section)).toEqual([
      ["A", "x"],
      ["A", "y"],
    ]);
  });
});

describe("groupIndexed", () => {
  it("groups consecutive indexed chunks by section", () => {
    const c = (section: string[], i: number) => ({
      chunk_index: i,
      text: `t${i}`,
      section,
      page_start: 1,
      page_end: 1,
      kind: "text" as const,
    });
    const groups = groupIndexed([c(["A"], 0), c(["A"], 1), c(["B"], 2)]);
    expect(groups.map((g) => [g.section, g.chunks.length])).toEqual([
      [["A"], 2],
      [["B"], 1],
    ]);
  });
});
