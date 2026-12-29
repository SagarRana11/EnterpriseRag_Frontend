import { describe, expect, it } from "vitest";

import { safeReturnTo } from "./return-to";

describe("AC-WEBAUTH-08 returnTo stays same-origin", () => {
  it.each([
    ["/docs?x=1", "/docs?x=1"],
    ["/", "/"],
    [null, "/"],
    ["", "/"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["/login?returnTo=/x", "/"],
    ["/\t/evil.example", "/"],
    ["/\n/evil.example", "/"],
    ["/\r/evil.example", "/"],
    ["/ /evil.example", "/"],
    ["/%2F/evil.example", "/%2F/evil.example"],
  ])("%s -> %s", (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });
});
