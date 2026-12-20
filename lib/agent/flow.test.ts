import { describe, expect, it } from "vitest";

import { emptyFlow, type Flow, hits, reduce } from "./flow";
import type { SseFrame } from "./sse";

const step = (name: string): SseFrame => ({ event: "step", data: { name } });
const trace = (node: string, data: object): SseFrame => ({ event: "trace", data: { node, data } });
const hit = {
  n: 1,
  document_id: "d",
  title: "Leave",
  page_start: 3,
  page_end: 3,
  section: [],
  score: 0.9,
  snippet: "s",
};

function run(frames: SseFrame[]): Flow {
  return frames.reduce((f, fr, i) => reduce(f, fr, 1000 + i * 100), emptyFlow());
}

describe("AC-WEBORCH-03 flow reducer", () => {
  it("builds 3 lanes, 2 search rounds and 1 retry for an L2 turn", () => {
    const subs = ["full-time", "part-time", "contractors"];
    const f = run([
      step("classifying"),
      trace("classify", { intent: "knowledge", complex: true, route: "l2" }),
      trace("rewrite", { query: "q", rewritten: false }),
      step("planning"),
      trace("plan", { subquestions: subs }),
      step("expanding"),
      trace("enhance", {
        lanes: subs.map((s) => ({ subquestion: s, expansions: [`${s} x`], hyde: "h" })),
        hyde_dropped: false,
      }),
      step("searching"),
      trace("retrieve_many", { loop: 0, queries: subs, hyde_count: 3, hits: [hit], degraded: [] }),
      step("evaluating"),
      trace("evaluate", { loop: 0, sufficient: false, missing: ["contractors"] }),
      step("retrying"),
      trace("reformulate", { loop: 1, queries: ["contractor leave"] }),
      step("searching"),
      trace("retrieve_many", {
        loop: 1,
        queries: ["contractor leave"],
        hyde_count: 0,
        hits: [hit, hit],
        degraded: [],
      }),
      step("evaluating"),
      trace("evaluate", { loop: 1, sufficient: true, missing: [] }),
      step("answering"),
      { event: "token", data: { text: "Answer" } },
      trace("answer", { outcome: "answered", cited: [1] }),
      { event: "done", data: { message_id: "m1" } },
    ]);
    expect(f.route).toBe("l2");
    expect(f.lanes.map((l) => l.subquestion)).toEqual(subs);
    expect(f.lanes[2].expansions).toEqual(["contractors x"]);
    expect(f.rounds).toHaveLength(2);
    expect(f.rounds[0].reformulate?.status).toBe("done");
    expect(f.rounds[1].reformulate).toBeNull();
    expect(hits(f.rounds[1].search)).toHaveLength(2);
    expect(f.rounds[0].evaluate.data?.missing).toEqual(["contractors"]);
    expect(f.outcome).toBe("answered");
    expect(f.answerText).toBe("Answer");
    expect(f.finished).toBe(true);
    expect(f.plan.startedAt).toBe(1300);
    expect(f.plan.endedAt).toBe(1400);
    expect(f.l1Search.status).toBe("pending");
  });

  it("keeps an L1 turn without lanes or rounds", () => {
    const f = run([
      step("classifying"),
      trace("classify", { intent: "knowledge", complex: false, route: "l1" }),
      step("searching"),
      trace("retrieve", { loop: 0, queries: ["q"], hyde_count: 0, hits: [hit], degraded: [] }),
      step("answering"),
      trace("answer", { outcome: "answered", cited: [] }),
    ]);
    expect(f.lanes).toEqual([]);
    expect(f.rounds).toEqual([]);
    expect(f.l1Search.status).toBe("done");
  });

  it("routes a plan fallback to the L1 search", () => {
    const f = run([
      trace("classify", { intent: "knowledge", complex: true, route: "l2" }),
      step("planning"),
      trace("plan", { fallback: "l1" }),
      step("searching"),
    ]);
    expect(f.plan.status).toBe("fallback");
    expect(f.l1Search.status).toBe("running");
    expect(f.rounds).toEqual([]);
  });

  it("marks running stages failed on error and ignores unknown events", () => {
    const f = run([
      step("classifying"),
      step("mystery"),
      { event: "weird", data: {} },
      trace("unknown_node", {}),
      { event: "error", data: { message: "down" } },
    ]);
    expect(f.classify.status).toBe("failed");
    expect(f.error).toBe("down");
  });
});
