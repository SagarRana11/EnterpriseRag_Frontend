import { expect, test } from "vitest";
import { emptyFlow, type Stage } from "@/lib/agent/flow";
import { summary } from "./labels";

const search = (data: Record<string, unknown>): Stage => ({ status: "done", data });
const hit = { n: 1, document_id: "d", title: "Policy", section: [], score: 0.89, snippet: "x" };

test("search summary says how many chunks were left out for a low score", () => {
  const stage = search({ hits: [hit], queries: ["q"], below_min_score: 6, min_score: 0.4 });
  expect(summary("l1Search", stage, emptyFlow())).toBe(
    "1 chunk from 1 query, best 0.89, 6 below 0.40 left out",
  );
});

test("search summary separates weak chunks from no chunks", () => {
  const weak = search({ hits: [], below_min_score: 8, min_score: 0.4 });
  expect(summary("l1Search", weak, emptyFlow())).toBe("8 chunks found, all scored below 0.40");
  expect(summary("l1Search", search({ hits: [] }), emptyFlow())).toBe("No matching chunks");
});
