import { beforeEach, describe, expect, it, vi } from "vitest";

import UploadPage from "../upload/page";
import DrivePage from "./page";

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));
beforeEach(() => redirect.mockReset());

describe("FR-WEBDOCS-01 old addresses", () => {
  it.each([
    [{}, "/documents"],
    [{ gdrive: "connected" }, "/documents?gdrive=connected"],
    [{ gdrive: "error" }, "/documents?gdrive=error"],
    [{ gdrive: "//evil.example" }, "/documents"],
  ])("AC-WEBDOCS-04: /drive with %o goes to %s", async (query, target) => {
    await DrivePage({ searchParams: Promise.resolve(query) });
    expect(redirect).toHaveBeenCalledWith(target);
  });

  it("/upload goes to /documents", () => {
    UploadPage();
    expect(redirect).toHaveBeenCalledWith("/documents");
  });
});
