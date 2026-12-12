import { describe, expect, it } from "vitest";

import { ACCEPT, MAX_BYTES, precheck } from "./precheck";

describe("FR-WEBUPLOAD-03 precheck", () => {
  it("accepts supported extensions, case-insensitive", () => {
    expect(precheck({ name: "a.PDF", size: 10 })).toBeNull();
    for (const ext of ACCEPT.split(",")) expect(precheck({ name: `f${ext}`, size: 1 })).toBeNull();
  });

  it("rejects unsupported or missing extensions", () => {
    expect(precheck({ name: "a.exe", size: 1 })).toBe("Unsupported file type (.exe)");
    expect(precheck({ name: "README", size: 1 })).toBe("Unsupported file type");
  });

  it("enforces the 50 MB limit inclusively", () => {
    expect(MAX_BYTES).toBe(52428800);
    expect(precheck({ name: "a.txt", size: 52428800 })).toBeNull();
    expect(precheck({ name: "a.txt", size: 52428801 })).toBe("File is larger than 50 MB");
  });
});
