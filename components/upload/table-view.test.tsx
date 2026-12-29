import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TableView } from "./table-view";

const TABLE = "| Rating | below 0.90 |\n|--------|------------|\n| 5 | 16.0 |\n| 4 | 12.5 |";

describe("TableView", () => {
  it("renders a markdown table", () => {
    render(<TableView text={TABLE} />);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("columnheader", { name: "below 0.90" })).toBeTruthy();
  });

  // Indexed table chunks start with their section path and caption (backend D-0138).
  it("renders the table of an indexed chunk and keeps the context above it", () => {
    const context = "3. Annual increase > 3.1 The merit matrix\nTable 1: Increase in percent";
    render(<TableView text={`${context}\n\n${TABLE}`} />);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("cell", { name: "16.0" })).toBeTruthy();
    expect(screen.getByText(/3\.1 The merit matrix/)).toBeTruthy();
    expect(screen.getByText(/Table 1: Increase in percent/)).toBeTruthy();
  });

  it("keeps text after the table and context that contains a pipe", () => {
    render(<TableView text={`HR | Pay\n${TABLE}\n* Paid once.`} />);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("HR | Pay")).toBeTruthy();
    expect(screen.getByText("* Paid once.")).toBeTruthy();
  });

  it("shows text that is not a table as it is", () => {
    render(<TableView text={"No table here\n---\nsecond line"} />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText(/second line/)).toBeTruthy();
  });
});
