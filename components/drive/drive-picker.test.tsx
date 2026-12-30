import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DrivePicker } from "./drive-picker";

const file = (id: string, name: string, supported = true) => ({
  id,
  name,
  mime_type: "text/plain",
  is_folder: false,
  supported,
  size: 2048,
  modified_time: "",
});
const folder = (id: string, name: string) => ({
  ...file(id, name, false),
  is_folder: true,
  size: null,
});

const TAGS = { departmentIds: ["d1"], classification: "internal" as const };

function setup(
  routes: Record<string, () => Response>,
  tags = TAGS,
  mode: "files" | "folder" = "files",
) {
  const authFetch = vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(
      routes[`${init?.method ?? "GET"} ${url}`]?.() ?? Response.json([], { status: 200 }),
    ),
  );
  const onImported = vi.fn();
  const onSyncFolder = vi.fn();
  render(
    <DrivePicker
      authFetch={authFetch}
      mode={mode}
      goesTo={tags.departmentIds.length ? "HR" : ""}
      onImported={onImported}
      onSyncFolder={onSyncFolder}
      onError={vi.fn()}
      tags={tags}
      ready={tags.departmentIds.length > 0}
    />,
  );
  return { authFetch, onImported, onSyncFolder };
}

describe("D-0060 Drive picker", () => {
  it("browses into folders and back via the path", async () => {
    const { authFetch } = setup({
      "GET /api/connectors/gdrive/browse?folder_id=root": () =>
        Response.json([folder("sub", "Reports")]),
      "GET /api/connectors/gdrive/browse?folder_id=sub": () =>
        Response.json([file("f1", "q3.pdf")]),
    });
    fireEvent.click(await screen.findByRole("button", { name: /Reports/ }));
    expect(await screen.findByLabelText("q3.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));
    await screen.findByRole("button", { name: /Reports/ });
    expect(authFetch).toHaveBeenCalledWith("/api/connectors/gdrive/browse?folder_id=sub");
  });

  it("imports only picked supported files", async () => {
    const { authFetch, onImported } = setup({
      "GET /api/connectors/gdrive/browse?folder_id=root": () =>
        Response.json([file("f1", "a.pdf"), file("p1", "b.png", false)]),
      "POST /api/connectors/gdrive/import": () => Response.json({ queued: true }, { status: 202 }),
    });
    expect(await screen.findByLabelText(/b\.png/)).toBeDisabled();
    const importBtn = screen.getByRole("button", { name: "Import files" });
    expect(importBtn).toBeDisabled();
    fireEvent.click(screen.getByLabelText("a.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "Import 1 file to HR" }));
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(new Map([["f1", "a.pdf"]])));
    const post = authFetch.mock.calls.find(([, i]) => i?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      file_ids: ["f1"],
      department_ids: ["d1"],
      classification: "internal",
    });
  });

  it("FR-WEBDEPT-03 folder mode syncs the open folder, never the whole Drive", async () => {
    const { onSyncFolder } = setup(
      {
        "GET /api/connectors/gdrive/browse?folder_id=root": () =>
          Response.json([folder("sub", "Reports"), file("f1", "a.pdf")]),
      },
      TAGS,
      "folder",
    );
    expect(screen.getByRole("button", { name: "Sync folder" })).toBeDisabled();
    expect(await screen.findByRole("button", { name: /a\.pdf/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Reports/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Sync “Reports” to HR" }));
    expect(onSyncFolder).toHaveBeenCalledWith("sub");
  });

  it("shows an error when a folder cannot be loaded", async () => {
    setup({
      "GET /api/connectors/gdrive/browse?folder_id=root": () =>
        Response.json({ detail: "x" }, { status: 409 }),
    });
    expect(await screen.findByText("Could not load this folder.")).toBeInTheDocument();
  });

  it("AC-WEBACC-02 import stays disabled until a department is chosen", async () => {
    setup(
      {
        "GET /api/connectors/gdrive/browse?folder_id=root": () =>
          Response.json([file("f1", "a.pdf")]),
      },
      { departmentIds: [], classification: "internal" },
    );
    fireEvent.click(await screen.findByLabelText("a.pdf"));
    expect(screen.getByRole("button", { name: "Import 1 file" })).toBeDisabled();
  });
});
