import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { cellText, FilePreview, parseCsv, previewKind } from "./file-preview";

const lib = vi.hoisted(() => ({ open: vi.fn(), excel: vi.fn() }));
vi.mock("@aiden0z/pptx-renderer", () => ({
  PptxViewer: { open: lib.open },
  RECOMMENDED_ZIP_LIMITS: { limited: true },
}));
vi.mock("read-excel-file/browser", () => ({ default: lib.excel }));

const OFFICE = "application/vnd.openxmlformats-officedocument.";
const PPTX = `${OFFICE}presentationml.presentation`;
const XLSX = `${OFFICE}spreadsheetml.sheet`;
const blob = new Blob(["x"]);

beforeEach(() => {
  lib.open.mockReset();
  lib.excel.mockReset();
});

describe("FR-WEBUPLOAD-12 original file preview", () => {
  it.each([
    ["application/pdf", "a.pdf", "pdf"],
    [`${OFFICE}wordprocessingml.document`, "a.docx", "docx"],
    [PPTX, "a.pptx", "pptx"],
    [XLSX, "a.xlsx", "xlsx"],
    ["application/octet-stream", "a.html", "html"], // the backend never sends text/html
    ["text/csv; charset=utf-8", "a.csv", "csv"],
    ["text/markdown", "a.md", "text"],
    ["text/plain", "a.txt", "text"],
    ["application/zip", "a.zip", null],
  ])("%s %s is shown as %s", (type, name, kind) => {
    expect(previewKind(type, name)).toBe(kind);
  });

  it("shows slides, blocks external media, and follows the chosen slide", async () => {
    const viewer = { goToSlide: vi.fn(), destroy: vi.fn() };
    lib.open.mockResolvedValue(viewer);
    const props = { name: "a.pptx", type: PPTX, blob };
    const { rerender, unmount } = render(<FilePreview {...props} />);
    await vi.waitFor(() => expect(screen.queryByText("Loading preview…")).toBeNull());
    expect(lib.open.mock.calls[0][2]).toMatchObject({
      externalMedia: "block",
      zipLimits: { limited: true },
    });
    rerender(<FilePreview {...props} page={3} />);
    expect(viewer.goToSlide).toHaveBeenCalledWith(2);
    unmount();
    expect(viewer.destroy).toHaveBeenCalled();
  });

  it("offers the fallback when a file cannot be read", async () => {
    lib.open.mockRejectedValue(new Error("broken"));
    render(
      <FilePreview name="a.pptx" type={PPTX} blob={blob} fallback={<a href="#x">Get it</a>} />,
    );
    expect(await screen.findByText("This file cannot be previewed.")).toBeTruthy();
    expect(screen.getByText("Get it")).toBeTruthy();
  });

  it("switches between sheets and says when rows are left out", async () => {
    lib.excel.mockResolvedValue([
      { sheet: "One", data: [["Name"], ["Ann"]] },
      { sheet: "Two", data: Array.from({ length: 501 }, (_, i) => [`row ${i}`]) },
    ]);
    render(<FilePreview name="a.xlsx" type={XLSX} blob={blob} />);
    expect(await screen.findByText("Ann")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    expect(screen.getByText("row 499")).toBeTruthy();
    expect(screen.queryByText("row 500")).toBeNull();
    expect(screen.getByText(/Showing the first 500 rows/)).toBeTruthy();
  });

  it("stored HTML runs in a sandbox and loads nothing from the network", async () => {
    render(
      <FilePreview name="a.html" type="application/octet-stream" blob={new Blob(["<p>Hi</p>"])} />,
    );
    const frame = await screen.findByTitle("Original: a.html");
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.getAttribute("srcdoc")).toMatch(/default-src 'none'.*<p>Hi<\/p>/);
  });

  it("reads quoted CSV fields and formats cells", () => {
    expect(parseCsv('a,"b, ""c"""\r\n1,2')).toEqual([
      ["a", 'b, "c"'],
      ["1", "2"],
    ]);
    expect(cellText(new Date("2026-10-27T00:00:00Z"))).toBe("2026-10-27");
    expect(cellText(0.1 + 0.2)).toBe("0.3");
    expect(cellText(null)).toBe("");
  });
});
