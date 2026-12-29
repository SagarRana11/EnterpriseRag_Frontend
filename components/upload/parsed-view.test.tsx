import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ParsedView } from "./parsed-view";

const many = {
  schema_version: 1,
  page_count: 1,
  elements: Array.from({ length: 450 }, (_, i) => ({
    kind: "text" as const,
    text: `para ${i}`,
    page: 1,
    section: [],
  })),
};

describe("FR-WEBUPLOAD-07 large documents", () => {
  it("renders 200 elements at a time with a show-more control", () => {
    render(<ParsedView parsed={many} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(200);
    fireEvent.click(screen.getByRole("button", { name: "Show 200 more (250 hidden)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(400);
    fireEvent.click(screen.getByRole("button", { name: "Show 50 more (50 hidden)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(450);
    expect(screen.queryByRole("button", { name: /more/ })).toBeNull();
  });
});
