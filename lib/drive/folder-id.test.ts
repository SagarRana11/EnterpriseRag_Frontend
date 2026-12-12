import { describe, expect, it } from "vitest";

import { folderId } from "./folder-id";

describe("FR-WEBDRIVE-05 folder id parsing", () => {
  it.each([
    ["1AbC_-9", "1AbC_-9"],
    ["  1AbC  ", "1AbC"],
    ["https://drive.google.com/drive/folders/1AbCdEf?usp=sharing", "1AbCdEf"],
    ["https://drive.google.com/drive/u/0/folders/XyZ_1", "XyZ_1"],
    ["https://drive.google.com/open?id=Q1w2", "Q1w2"],
  ])("%s → %s", (input, expected) => {
    expect(folderId(input)).toBe(expected);
  });

  it.each(["", "a b", "x'or'1", "https://example.com/nothing here"])("rejects %j", (input) => {
    expect(folderId(input)).toBeNull();
  });
});
