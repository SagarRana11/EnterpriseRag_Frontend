import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UploadReport } from "./upload-report";
import { accessValue, memberMe, superAdminMe } from "@/lib/access/test-access";

const session = {
  user: { role: "admin" } as { role: string },
  authFetch: vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(),
};
vi.mock("@/components/auth/session-provider", () => ({ useSession: () => session }));

// FR-WEBACC-03: page gates read the access context (Super Admin unless a test says otherwise).
const access = { value: accessValue(superAdminMe()) };
vi.mock("@/components/access/access-provider", () => ({ useAccess: () => access.value }));

// The picker has its own tests; here it files every upload under one department.
const picker = { departmentIds: ["fin"] };
vi.mock("@/components/access/access-tags-picker", async () => {
  const { useEffect } = await import("react");
  return {
    AccessTagsPicker: ({ onChange }: { onChange: (t: unknown) => void }) => {
      useEffect(() => {
        onChange({ departmentIds: picker.departmentIds, classification: "internal" });
      }, [onChange]);
      return null;
    },
  };
});

const DOC = "3f2b8c1e-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
type Check = { name: string; result: string; detail: string | null };
const all = (result: string): Check[] =>
  ["malware", "parsing", "prompt_injection", "pii"].map((name) => ({ name, result, detail: null }));
const detail = (checks: Check[]) => Response.json({ id: DOC, latest_version: { checks } });

function file(name: string, size = 5): File {
  const f = new File(["x"], name);
  Object.defineProperty(f, "size", { value: size });
  return f;
}
function pick(...files: File[]) {
  fireEvent.change(screen.getByLabelText("Choose files"), { target: { files } });
}
const gets = () => session.authFetch.mock.calls.filter(([, i]) => !i?.method).length;

beforeEach(() => {
  access.value = accessValue(superAdminMe());
  picker.departmentIds = ["fin"];
  session.user = { role: "admin" };
  session.authFetch.mockReset();
});

describe("AC-WEBACC-03 upload by department role", () => {
  it("a contributor sees the upload controls", () => {
    access.value = accessValue(memberMe({ fin: "contributor" }));
    render(<UploadReport />);
    expect(screen.getByLabelText("Choose files")).toBeTruthy();
  });

  it("a viewer does not", () => {
    access.value = accessValue(memberMe({ fin: "viewer" }));
    render(<UploadReport />);
    expect(screen.queryByLabelText("Choose files")).toBeNull();
  });

  it("says so when /access/me fails instead of hiding the page as forbidden", () => {
    access.value = accessValue(null, "error");
    render(<UploadReport />);
    expect(screen.getByRole("alert").textContent).toMatch(/Could not load your permissions/);
  });

  it("waits for /access/me before deciding", () => {
    access.value = accessValue(null, "loading");
    render(<UploadReport />);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
  });
});

describe("AC-WEBUPLOAD-04 roles", () => {
  it("non-admin sees no controls", () => {
    access.value = accessValue(memberMe({}));
    render(<UploadReport />);
    expect(screen.getByText("You cannot file documents in any department.")).toBeTruthy();
    expect(screen.queryByLabelText("Choose files")).toBeNull();
  });
});

describe("AC-WEBUPLOAD-02 errors", () => {
  it("file picker does not grey out any file; the pre-check explains rejections", () => {
    render(<UploadReport />);
    expect(screen.getByLabelText("Choose files").hasAttribute("accept")).toBe(false);
  });

  it("pre-check failure shows a message without a request", async () => {
    render(<UploadReport />);
    pick(file("virus.exe"));
    expect(await screen.findByText("Unsupported file type (.exe)")).toBeTruthy();
    expect(session.authFetch.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(0);
  });

  it("shows backend upload error", async () => {
    session.authFetch.mockResolvedValue(
      Response.json({ detail: "Unsupported file type" }, { status: 415 }),
    );
    render(<UploadReport />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Unsupported file type")).toBeTruthy();
  });
});

describe("AC-WEBUPLOAD-03 report", () => {
  it("polls until no check is pending and shows each result", async () => {
    const quarantined: Check[] = [
      { name: "malware", result: "passed", detail: null },
      { name: "parsing", result: "passed", detail: null },
      {
        name: "prompt_injection",
        result: "issue_found",
        detail: "Rule jailbreak matched; awaiting Admin decision",
      },
      { name: "pii", result: "passed", detail: null },
    ];
    const replies = [detail(all("pending")), detail(quarantined)];
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : (replies.shift() ?? detail(quarantined)),
      ),
    );
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Rule jailbreak matched; awaiting Admin decision")).toBeTruthy();
    expect(screen.getByText("Prompt injection")).toBeTruthy();
    expect(screen.getAllByText("issue found")).toHaveLength(1);
    const after = gets();
    await new Promise((r) => setTimeout(r, 50));
    expect(gets()).toBe(after);
    const post = session.authFetch.mock.calls.find(([, i]) => i?.method === "POST");
    expect(post?.[0]).toBe("/api/documents");
    expect(post?.[1]?.body).toBeInstanceOf(FormData);
    const form = post?.[1]?.body as FormData;
    // AC-WEBACC-01: backend FR-ACC-08 tags travel with the file.
    expect(form.getAll("departments")).toEqual(["fin"]);
    expect(form.get("classification")).toBe("internal");
  });

  it("two files make two cards and two uploads", async () => {
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : detail(all("passed")),
      ),
    );
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"), file("b.md"));
    expect(await screen.findByText("a.pdf")).toBeTruthy();
    expect(screen.getByText("b.md")).toBeTruthy();
    await waitFor(() =>
      expect(session.authFetch.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(2),
    );
  });

  it("gives up after the timeout", async () => {
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : detail(all("pending")),
      ),
    );
    render(<UploadReport pollMs={10} timeoutMs={40} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Still processing; check later")).toBeTruthy();
    const after = gets();
    await new Promise((r) => setTimeout(r, 50));
    expect(gets()).toBe(after);
  });

  it("stops polling on unmount", async () => {
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : detail(all("pending")),
      ),
    );
    const { unmount } = render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    await waitFor(() => expect(gets()).toBeGreaterThan(0));
    unmount();
    const after = gets();
    await new Promise((r) => setTimeout(r, 50));
    expect(gets()).toBe(after);
  });
});

describe("error paths", () => {
  it("network failure on upload shows an error instead of hanging", async () => {
    session.authFetch.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Upload failed (network)")).toBeTruthy();
  });

  it("network failure while polling keeps polling", async () => {
    let n = 0;
    session.authFetch.mockImplementation((_u, init) => {
      if (init?.method === "POST")
        return Promise.resolve(Response.json({ document_id: DOC }, { status: 202 }));
      n += 1;
      return n === 1
        ? Promise.reject(new TypeError("offline"))
        : Promise.resolve(detail(all("passed")));
    });
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Done")).toBeTruthy();
  });

  it("stops polling on a 404 and says so", async () => {
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : Response.json({ detail: "Not found" }, { status: 404 }),
      ),
    );
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Could not load report (404)")).toBeTruthy();
    const after = gets();
    await new Promise((r) => setTimeout(r, 50));
    expect(gets()).toBe(after);
  });
});

describe("FR-WEBUPLOAD-07 parsed output", () => {
  it("shows parsed elements and raw JSON for a parsed version", async () => {
    const VID = "9a8b7c6d-1d2a-4c5b-9e7f-0a1b2c3d4e5f";
    const parsed = {
      schema_version: 1,
      page_count: 2,
      elements: [
        { kind: "heading", text: "Payroll", page: 1, section: ["Payroll"] },
        { kind: "text", text: "Email: <EMAIL_ADDRESS>", page: 2, section: ["Payroll"] },
      ],
    };
    session.authFetch.mockImplementation((url, init) => {
      if (init?.method === "POST")
        return Promise.resolve(Response.json({ document_id: DOC }, { status: 202 }));
      if (url.endsWith("/parsed")) return Promise.resolve(Response.json(parsed));
      return Promise.resolve(
        Response.json({ id: DOC, latest_version: { id: VID, checks: all("passed") } }),
      );
    });
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    fireEvent.click(await screen.findByRole("button", { name: "View parsed output" }));
    expect(await screen.findByText("Email: <EMAIL_ADDRESS>")).toBeTruthy();
    expect(screen.getByText("2 pages, 2 elements")).toBeTruthy();
    const call = session.authFetch.mock.calls.find(([u]) => u.endsWith("/parsed"));
    expect(call?.[0]).toBe(`/api/documents/${DOC}/versions/${VID}/parsed`);
    fireEvent.click(screen.getByRole("button", { name: "Show raw JSON" }));
    expect(screen.getByText(/"schema_version": 1/)).toBeTruthy();
  });

  it("no button when parsing did not pass", async () => {
    const failed: Check[] = [
      { name: "malware", result: "issue_found", detail: "Malware detected" },
      { name: "parsing", result: "not_run", detail: null },
      { name: "prompt_injection", result: "not_run", detail: null },
      { name: "pii", result: "not_run", detail: null },
    ];
    session.authFetch.mockImplementation((_u, init) =>
      Promise.resolve(
        init?.method === "POST"
          ? Response.json({ document_id: DOC }, { status: 202 })
          : Response.json({ id: DOC, latest_version: { id: "v", checks: failed } }),
      ),
    );
    render(<UploadReport pollMs={10} />);
    pick(file("a.pdf"));
    expect(await screen.findByText("Malware detected")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "View parsed output" })).toBeNull();
  });
});

describe("AC-WEBUPLOAD-06 earlier uploads", () => {
  const stored = (id: string, name: string, created: string, result: string) => ({
    id,
    created_at: created,
    latest_version: { id: `${id}-v`, filename: name, size_bytes: 2048, checks: all(result) },
  });

  it("lists earlier uploads newest first and polls the ones still pending", async () => {
    const OLD = "11111111-1111-4111-8111-111111111111";
    session.authFetch.mockImplementation((url) => {
      if (url === "/api/documents")
        return Promise.resolve(
          Response.json([
            stored(OLD, "old.pdf", "2026-12-10T10:00:00Z", "passed"),
            stored(DOC, "new.docx", "2026-12-12T10:00:00Z", "pending"),
          ]),
        );
      return Promise.resolve(detail(all("passed")));
    });
    render(<UploadReport pollMs={5} />);
    await screen.findByLabelText("old.pdf");
    const cards = screen.getAllByRole("region");
    const names = cards.map((c) => c.getAttribute("aria-label"));
    expect(names.indexOf("new.docx")).toBeLessThan(names.indexOf("old.pdf"));
    expect(screen.getByLabelText("old.pdf").textContent).toContain("Done");
    await waitFor(() =>
      expect(session.authFetch.mock.calls.some(([u]) => u === `/api/documents/${DOC}`)).toBe(true),
    );
    await waitFor(() => expect(screen.getByLabelText("new.docx").textContent).toContain("Done"));
    expect(session.authFetch.mock.calls.some(([u]) => u === `/api/documents/${OLD}`)).toBe(false);
  });

  it("shows only documents in the departments ticked under File under", async () => {
    const OTHER = "22222222-2222-4222-8222-222222222222";
    session.authFetch.mockImplementation((url) => {
      if (url === "/api/documents")
        return Promise.resolve(
          Response.json([
            {
              ...stored(OTHER, "risk.pdf", "2026-12-10T10:00:00Z", "passed"),
              department_ids: ["risk"],
            },
            {
              ...stored(DOC, "fin.docx", "2026-12-12T10:00:00Z", "passed"),
              department_ids: ["fin"],
            },
          ]),
        );
      return Promise.resolve(detail(all("passed")));
    });
    render(<UploadReport pollMs={5} />);
    await screen.findByLabelText("fin.docx");
    expect(screen.queryByLabelText("risk.pdf")).toBeNull();
  });
});

describe("AC-WEBACC-01 departments required", () => {
  it("file picker is disabled and nothing uploads without a department", () => {
    picker.departmentIds = [];
    render(<UploadReport />);
    expect(screen.getByLabelText("Choose files")).toBeDisabled();
    fireEvent.drop(screen.getByRole("region", { name: "Upload" }), {
      dataTransfer: { files: [file("a.pdf")] },
    });
    expect(screen.getByText("Choose at least one department first.")).toBeTruthy();
    expect(session.authFetch.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(0);
  });
});

describe("FR-WEBUPLOAD-09 delete", () => {
  const list = [
    {
      id: DOC,
      created_at: "2026-12-12T10:00:00Z",
      department_ids: ["fin"],
      latest_version: { id: "v", filename: "old.pdf", size_bytes: 2048, checks: all("passed") },
    },
  ];
  const reply = (deleted: Response | Error) =>
    session.authFetch.mockImplementation((_u, init) => {
      if (init?.method !== "DELETE") return Promise.resolve(Response.json(list));
      return deleted instanceof Error ? Promise.reject(deleted) : Promise.resolve(deleted);
    });
  const deletes = () => session.authFetch.mock.calls.filter(([, i]) => i?.method === "DELETE");
  const open = async () =>
    fireEvent.click(await screen.findByRole("button", { name: "Delete old.pdf" }));
  const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Delete document" }));

  it("asks first, then deletes and removes the row", async () => {
    reply(new Response(null, { status: 204 }));
    render(<UploadReport />);
    await open();
    expect(deletes()).toHaveLength(0);
    confirm();
    expect(await screen.findByText("old.pdf deleted.")).toBeTruthy();
    expect(deletes()[0][0]).toBe(`/api/documents/${DOC}`);
    expect(screen.queryByLabelText("old.pdf")).toBeNull();
  });

  it("cancel keeps the document", async () => {
    reply(new Response(null, { status: 204 }));
    render(<UploadReport />);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deletes()).toHaveLength(0);
    expect(screen.getByLabelText("old.pdf")).toBeTruthy();
  });

  it.each([
    [new Response(null, { status: 403 }), /not allowed to delete/],
    [new TypeError("offline"), /Could not reach the server/],
  ])("a failed delete says why and keeps the row", async (result, message) => {
    reply(result);
    render(<UploadReport />);
    await open();
    confirm();
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(screen.getByLabelText("old.pdf")).toBeTruthy();
  });

  it("a contributor sees no delete button", async () => {
    access.value = accessValue(memberMe({ fin: "contributor" }));
    reply(new Response(null, { status: 204 }));
    render(<UploadReport />);
    await screen.findByLabelText("old.pdf");
    expect(screen.queryByRole("button", { name: "Delete old.pdf" })).toBeNull();
  });
});
