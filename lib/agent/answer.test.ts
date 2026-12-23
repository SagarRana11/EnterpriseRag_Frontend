import { describe, expect, it } from "vitest";

import { blocks, inline } from "./answer";

describe("answer formatting", () => {
  it("splits paragraphs, headings and lists", () => {
    expect(
      blocks("Intro\nline\n\n## Leave\n- a\n- **b**\n\n1. one\n2. two").map((b) => b.kind),
    ).toEqual(["p", "h", "ul", "ol"]);
  });

  it("keeps unfinished marks and HTML as text while streaming", () => {
    expect(inline("is **bol")).toEqual([{ kind: "text", text: "is **bol" }]);
    expect(blocks("<script>x</script>")).toEqual([
      { kind: "p", content: [{ kind: "text", text: "<script>x</script>" }] },
    ]);
    expect(blocks("```\nabc")).toEqual([{ kind: "pre", text: "abc" }]);
  });

  it("keeps list numbering across gaps", () => {
    expect(blocks("3. three")).toMatchObject([{ kind: "ol", start: 3 }]);
  });
});
