import { describe, expect, it } from "vitest";

import { type Progress, stageOf } from "./stage";

const version = (
  status: NonNullable<Progress["latest_version"]>["status"],
  result: "passed" | "issue_found" = "passed",
) => ({
  version: 2,
  status,
  checks: [{ name: "pii" as const, result, detail: null }],
});

describe("AC-WEBUPLOAD-07 document stage", () => {
  it.each([
    [{ latest_version: version("pending") }, "Waiting to be parsed", "checks"],
    [{ latest_version: version("processing") }, "Parsing…", "checks"],
    [{ latest_version: version("ready") }, "Parsed, waiting to be indexed", "index"],
    [
      { latest_version: version("ready"), index_status: "pending" },
      "Parsed, waiting to be indexed",
      "index",
    ],
    [{ latest_version: version("ready"), index_status: "indexing" }, "Parsed, indexing…", "index"],
    [
      {
        latest_version: version("ready"),
        index_status: "indexed",
        indexed_version: 2,
        chunk_count: 218,
      },
      "Indexed, 218 chunks",
      "settled",
    ],
    [
      { latest_version: version("ready"), index_status: "failed" },
      "Parsed, indexing failed",
      "settled",
    ],
    [{ latest_version: version("failed") }, "Failed", "settled"],
    [{ latest_version: version("rejected") }, "Rejected", "settled"],
    [{ latest_version: version("quarantined") }, "On hold for review", "settled"],
  ] as [Progress, string, string][])("%#: %o", (doc, text, phase) => {
    expect(stageOf(doc)).toMatchObject({ text, phase });
  });

  it("a new version is not shown as indexed while only the old one is", () => {
    const doc: Progress = {
      latest_version: version("ready"),
      index_status: "indexed",
      indexed_version: 1,
      chunk_count: 9,
    };
    expect(stageOf(doc).text).toBe("Parsed, waiting to be indexed");
  });

  it.each([
    ["malware", "Scanning for malware…"],
    ["parsing", "Parsing…"],
    ["picture_description", "Describing pictures…"],
    ["prompt_injection", "Checking for prompt injection…"],
    ["pii", "Scanning for PII…"],
  ] as const)("AC-WEBUPLOAD-09: names the running step %s", (name, text) => {
    const doc: Progress = {
      latest_version: {
        version: 1,
        status: "processing",
        checks: [
          { name, result: "running", detail: null },
          { name: "pii", result: "pending", detail: null },
        ],
      },
    };
    expect(stageOf(doc)).toMatchObject({ text, tone: "busy", phase: "checks" });
  });

  it("is green only when no check found an issue", () => {
    const doc = (result: "passed" | "issue_found"): Progress => ({
      latest_version: version("ready", result),
      index_status: "indexed",
      indexed_version: 2,
      chunk_count: 1,
    });
    expect(stageOf(doc("passed"))).toMatchObject({ text: "Indexed, 1 chunk", tone: "ok" });
    expect(stageOf(doc("issue_found")).tone).toBe("warn");
  });
});
