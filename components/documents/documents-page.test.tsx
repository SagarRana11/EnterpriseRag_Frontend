import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { accessValue, memberMe } from "@/lib/access/test-access";

import { DocumentsPage } from "./documents-page";
import {
  access,
  asSuper,
  backend,
  bodyOf,
  calls,
  checks,
  click,
  dept,
  doc,
  drop,
  file,
  go,
  reset,
  row,
  type Routes,
  session,
} from "./test-page";

vi.mock("next/navigation", async () => ({
  useSearchParams: (await import("./test-page")).useSearchParams,
}));
vi.mock("@/components/auth/session-provider", async () => {
  const { session } = await import("./test-page");
  return { useSession: () => session };
});
vi.mock("@/components/access/access-provider", async () => {
  const { access } = await import("./test-page");
  return { useAccess: () => access.value };
});

const assign = vi.fn();
const HR = dept("hr", "HR");
const PAY = dept("pay", "Payments");
const LIST = "GET /api/documents";
const POST = "POST /api/documents";

const show = (timing = {}) => render(<DocumentsPage {...timing} />);

beforeEach(() => {
  reset();
  asSuper(HR, PAY);
  vi.stubGlobal("location", { ...window.location, assign });
  assign.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const connected: Routes = {
  "GET /api/connectors/gdrive": () =>
    Response.json({ account_email: "me@drive.example", status: "active" }),
  "GET /api/connectors/gdrive/folders": () =>
    Response.json([
      {
        id: "r1",
        folder_id: "F1",
        name: "HR policies",
        department_ids: ["hr"],
        classification: "internal",
        last_synced_at: null,
      },
      {
        id: "r2",
        folder_id: "F2",
        name: "UPI files",
        department_ids: ["pay"],
        classification: "public",
        last_synced_at: null,
      },
    ]),
  "GET /api/connectors/gdrive/browse?folder_id=root": () =>
    Response.json([
      {
        id: "f9",
        name: "New.pdf",
        mime_type: "application/pdf",
        is_folder: false,
        supported: true,
        size: 10,
        modified_time: "",
      },
    ]),
  "POST /api/connectors/gdrive/import": () => Response.json({ queued: true }, { status: 202 }),
  [LIST]: () =>
    Response.json([
      doc("d1", "Leave.pdf"),
      doc("d2", "UPI.pdf", { source: "gdrive", department_ids: ["pay"] }),
    ]),
};
const accepted = () => Response.json({ document_id: "new" }, { status: 202 });
const openTab = async (name: RegExp) => fireEvent.click(await screen.findByRole("tab", { name }));
const openHr = () => click("HR 1 document");
const choose = async (...files: File[]) => {
  await click(/^Add (documents|to )/);
  fireEvent.change(screen.getByLabelText("Choose files"), { target: { files } });
};
const mode = (name: RegExp) => fireEvent.click(screen.getByRole("radio", { name }));

describe("one list (FR-WEBDOCS-02)", () => {
  it("AC-WEBDOCS-01: shows files from both sources, with how far each one got", async () => {
    backend(connected);
    show();
    expect(await row("Leave.pdf")).toHaveTextContent(/Upload.*Indexed, 7 chunks.*HR · internal/);
    expect(await row("UPI.pdf")).toHaveTextContent(/Google Drive.*Payments · internal/);
  });

  it("AC-WEBDEPT-01: an open department shows only its own documents and folders", async () => {
    backend(connected);
    show();
    await openHr();
    expect(screen.getByRole("heading", { name: /^HR/ })).toBeInTheDocument();
    expect(await row("Leave.pdf")).toBeInTheDocument();
    expect(screen.queryByText("UPI.pdf")).toBeNull();
    await openTab(/Synced folders\s*1$/);
    expect(screen.getByText("New files go to HR, internal")).toBeInTheDocument();
    expect(screen.getByText("F1")).toBeInTheDocument();
    expect(screen.queryByText("UPI files")).toBeNull();
  });

  it("marks a document that needs review", async () => {
    backend({
      [LIST]: () => Response.json([doc("d1", "memo.pdf", {}, { injection_risk: "suspicious" })]),
    });
    show();
    expect(await row("memo.pdf")).toHaveTextContent("Needs review");
  });

  it("says when the list cannot be loaded", async () => {
    backend({ [LIST]: () => new Response(null, { status: 502 }) });
    show();
    expect(await screen.findByText(/Could not load the documents/)).toBeInTheDocument();
    expect(screen.queryByText("No documents yet")).toBeNull();
  });
});

describe("Google Drive imports (FR-WEBDRIVE-08)", () => {
  const imports = (over: object): Routes => ({
    ...connected,
    "GET /api/connectors/gdrive/imports": () =>
      Response.json([
        {
          file_id: "f1",
          name: "plan.pdf",
          reason: null,
          document_id: null,
          updated_at: "",
          ...over,
        },
      ]),
  });

  it.each([
    [{ state: "queued" }, "Waiting to start"],
    [{ state: "downloading" }, "Downloading from Drive…"],
    [{ state: "failed", reason: "Google said no." }, "Google said no."],
    [{ state: "skipped", reason: "Too large." }, "Too large."],
  ])("AC-WEBDRIVE-05: a file that is not a document yet: %o", async (over, text) => {
    backend(imports(over));
    show();
    expect(await row("plan.pdf")).toHaveTextContent(text);
  });

  it("an import that changed nothing says so on its document", async () => {
    backend(imports({ state: "unchanged", document_id: "d1" }));
    show();
    expect(await row("Leave.pdf")).toHaveTextContent("Already imported, no changes in Drive.");
    expect(screen.queryByRole("row", { name: "plan.pdf" })).toBeNull();
  });

  it("AC-WEBDEPT-03: an import that cannot be placed is counted, not hidden", async () => {
    backend(imports({ state: "failed", reason: "No access." }));
    show();
    await openHr();
    expect(screen.queryByText("plan.pdf")).toBeNull();
    expect(screen.getByText(/1 import has no department yet/)).toBeInTheDocument();
    await click("Show all departments");
    expect(await row("plan.pdf")).toBeInTheDocument();
  });
});

describe("adding from the computer", () => {
  it("AC-WEBDEPT-02: inside a department the file goes there", async () => {
    let docs = [doc("d1", "Leave.pdf")];
    backend({
      [LIST]: () => Response.json(docs),
      [POST]: () => {
        docs = [doc("new", "a.pdf"), ...docs];
        return accepted();
      },
    });
    show();
    await openHr();
    await choose(file("a.pdf"));
    expect(screen.getByText("Goes to HR, internal")).toBeInTheDocument();
    await click("Add 1 file to HR");
    // Once it is a document, its upload no longer stands beside it.
    await screen.findByRole("button", { name: "Open a.pdf" });
    expect(screen.getAllByRole("row", { name: "a.pdf" })).toHaveLength(1);
    const form = bodyOf(POST) as FormData;
    expect(form.getAll("departments")).toEqual(["hr"]);
    expect(form.get("classification")).toBe("internal");
  });

  it("names a file it will not add, and sends the others", async () => {
    backend({ ...connected, [POST]: accepted });
    show();
    await openHr();
    await choose(file("virus.exe"), file("a.pdf"), file("b.md"));
    expect(screen.getByText("Unsupported file type (.exe). It is not added.")).toBeInTheDocument();
    await click("Leave out b.md");
    await click("Add 1 file to HR");
    await waitFor(() => expect(calls().filter((c) => c === POST)).toHaveLength(1));
  });

  it.each([
    [() => Response.json({ detail: "Too many files" }, { status: 429 }), "Too many files"],
    [() => Promise.reject(new TypeError("offline")), "Upload failed (network)"],
  ])("a failed upload says why, and stays in view in another department", async (reply, text) => {
    backend({ ...connected, [POST]: reply });
    show();
    await openHr();
    await choose(file("a.pdf"));
    await click("Add 1 file to HR");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    await click("Payments 1 document");
    expect(await row("a.pdf")).toHaveTextContent(text);
  });
});

describe("drop anywhere (FR-WEBDOCS-04)", () => {
  it("inside a department the files are sent at once", async () => {
    backend({ ...connected, [POST]: accepted });
    show();
    await openHr();
    drop(file("a.pdf"), file("bad.exe"));
    expect(await row("bad.exe")).toHaveTextContent("Unsupported file type (.exe)");
    expect((bodyOf(POST) as FormData).getAll("departments")).toEqual(["hr"]);
    expect(calls().filter((c) => c === POST)).toHaveLength(1);
  });

  it("AC-WEBDOCS-05: with all departments open, nothing is sent until one is chosen", async () => {
    backend({
      ...connected,
      [POST]: accepted,
      "GET /api/departments": () =>
        Response.json([{ id: "hr", slug: "hr", name: "HR", kind: "normal", status: "active" }]),
    });
    show();
    await row("Leave.pdf");
    drop(file("a.pdf"));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("a.pdf")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Add 1 file" })).toBeDisabled();
    // A second drop, while the dialog is open, joins the first.
    drop(file("b.pdf"));
    expect(calls()).not.toContain(POST);
    fireEvent.click(await dialog.findByLabelText("HR"));
    fireEvent.click(dialog.getByRole("button", { name: "Add 2 files to HR" }));
    await waitFor(() => expect(calls().filter((c) => c === POST)).toHaveLength(2));
  });

  it("AC-WEBDEPT-04: a department the person only reads takes no files, and says so", async () => {
    access.value = accessValue(memberMe({ fin: "contributor", hr: "viewer" }));
    backend({});
    show();
    await click("hr 0 documents");
    expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull();
    drop(file("a.pdf"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can read hr documents, but not add any. Nothing was uploaded.",
    );
    expect(calls()).not.toContain(POST);
  });

  it("leaves dragged text alone", async () => {
    backend(connected);
    show();
    await row("Leave.pdf");
    const kept = fireEvent.drop(document.body, {
      dataTransfer: { types: ["text/plain"], files: [] },
    });
    expect(kept).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("adding from Google Drive", () => {
  it("imports picked files into the open department", async () => {
    backend(connected);
    show();
    await openHr();
    await click("Add to HR");
    mode(/From Google Drive/);
    fireEvent.click(await screen.findByLabelText("New.pdf"));
    await click("Import 1 file to HR");
    expect(await screen.findByText("Importing 1 file to HR.")).toBeInTheDocument();
    expect(JSON.parse(String(bodyOf("POST /api/connectors/gdrive/import")))).toEqual({
      file_ids: ["f9"],
      department_ids: ["hr"],
      classification: "internal",
    });
  });

  const addFolder = async (link: string) => {
    await openHr();
    await click("Add to HR");
    mode(/Sync a Drive folder/);
    fireEvent.change(await screen.findByLabelText("Folder ID or URL"), { target: { value: link } });
    await click("Add folder");
  };

  it("AC-WEBDRIVE-03: keeps a folder in sync by its link", async () => {
    backend({
      ...connected,
      "POST /api/connectors/gdrive/folders": () => Response.json({}, { status: 201 }),
    });
    show();
    await addFolder("https://drive.google.com/drive/folders/NEW_1?usp=sharing");
    expect(await screen.findByText("Folder added. Its files go to HR.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Synced folders/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(JSON.parse(String(bodyOf("POST /api/connectors/gdrive/folders")))).toEqual({
      folder_id: "NEW_1",
      department_ids: ["hr"],
      classification: "internal",
    });
  });

  it("refuses something that is not a folder without asking the backend", async () => {
    backend(connected);
    show();
    await addFolder("not a folder");
    expect(await screen.findByRole("alert")).toHaveTextContent(/folder ID or folder URL/);
    expect(calls()).not.toContain("POST /api/connectors/gdrive/folders");
  });

  it("says when Drive does not know the folder", async () => {
    backend({
      ...connected,
      "POST /api/connectors/gdrive/folders": () => new Response(null, { status: 404 }),
    });
    show();
    await addFolder("Missing1");
    expect(await screen.findByRole("alert")).toHaveTextContent(/not found in Drive/);
  });

  it("offers to connect when no account is", async () => {
    backend({
      ...connected,
      "GET /api/connectors/gdrive": () => new Response(null, { status: 404 }),
      "GET /api/connectors/gdrive/auth-url": () =>
        Response.json({ url: "https://accounts.google.com/x" }),
    });
    show();
    await openHr();
    await click("Add to HR");
    mode(/From Google Drive/);
    await click("Connect Google Drive");
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/x"));
  });
});

describe("the connected account (FR-WEBDRIVE-02..07)", () => {
  const account = async (routes: Routes) => {
    backend({ ...connected, ...routes });
    show();
    await openTab(/Synced folders/);
  };

  it("shows it, removes a folder and syncs", async () => {
    await account({
      "DELETE /api/connectors/gdrive/folders/r1": () => new Response(null, { status: 204 }),
      "POST /api/connectors/gdrive/sync": () => Response.json({ queued: true }, { status: 202 }),
    });
    expect(await screen.findByText("me@drive.example")).toBeInTheDocument();
    fireEvent.click((await screen.findAllByRole("button", { name: "Remove" }))[0]);
    await waitFor(() => expect(calls()).toContain("DELETE /api/connectors/gdrive/folders/r1"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Sync now" })).toBeEnabled());
    await click("Sync now");
    expect(await screen.findByText(/Sync queued/)).toBeInTheDocument();
  });

  it("says when removing a folder fails", async () => {
    await account({
      "DELETE /api/connectors/gdrive/folders/r1": () =>
        Response.json({ detail: "Not found" }, { status: 404 }),
    });
    fireEvent.click((await screen.findAllByRole("button", { name: "Remove" }))[0]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not found");
  });

  it("explains when the server has no Drive config", async () => {
    await account({ "GET /api/connectors/gdrive": () => new Response(null, { status: 503 }) });
    expect(await screen.findByText(/not configured on the server/)).toBeInTheDocument();
  });

  it("a revoked connection offers Reconnect", async () => {
    await account({
      "GET /api/connectors/gdrive": () =>
        Response.json({ account_email: "me@drive.example", status: "revoked" }),
      "GET /api/connectors/gdrive/auth-url": () =>
        Response.json({ url: "https://accounts.google.com/x" }),
    });
    await click("Reconnect");
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/x"));
  });

  it("refuses a sign-in address that is not Google's", async () => {
    await account({
      "GET /api/connectors/gdrive": () => new Response(null, { status: 404 }),
      "GET /api/connectors/gdrive/auth-url": () => Response.json({ url: "javascript:alert(1)" }),
    });
    await click("Connect Google Drive");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Unexpected sign-in address/);
    expect(assign).not.toHaveBeenCalled();
  });

  it("a server error is reported, not shown as disconnected", async () => {
    await account({ "GET /api/connectors/gdrive": () => new Response(null, { status: 500 }) });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not load/);
    expect(screen.queryByRole("button", { name: "Connect Google Drive" })).toBeNull();
  });

  it.each([
    ["connected", "status", "Google Drive connected."],
    ["error", "alert", /connection failed/],
  ])("AC-WEBDOCS-04: says how Google sign-in ended: %s", async (result, role, text) => {
    go(`gdrive=${result}`);
    backend(connected);
    show();
    expect(await screen.findByRole(role)).toHaveTextContent(text);
  });
});

describe("roles", () => {
  it.each(["dept_admin", "contributor"])("AC-WEBDOCS-03: a %s sees nothing of Drive", async (r) => {
    access.value = accessValue(memberMe({ hr: r }));
    backend(connected);
    show();
    await row("Leave.pdf");
    expect(screen.queryByRole("tab")).toBeNull();
    await click("Add documents");
    expect(screen.queryByRole("radio", { name: /Drive/ })).toBeNull();
    expect(calls().filter((c) => c.includes("gdrive"))).toEqual([]);
  });

  it("AC-WEBUPLOAD-04: someone who may not file documents gets no page and no calls", async () => {
    access.value = accessValue(memberMe({ hr: "viewer" }));
    backend(connected);
    show();
    expect(screen.getByText("You cannot file documents in any department.")).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 10)));
    expect(session.authFetch).not.toHaveBeenCalled();
  });

  it("waits for permissions, and says when they cannot be loaded", () => {
    access.value = accessValue(null, "loading");
    const { unmount } = show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    unmount();
    access.value = accessValue(null, "error");
    show();
    expect(screen.getByRole("alert")).toHaveTextContent(/Could not load your permissions/);
  });
});

describe("following a document (FR-WEBUPLOAD-05, 10)", () => {
  // A Dept Admin: no Drive, so nothing is asked once every document is settled.
  beforeEach(() => {
    access.value = accessValue(memberMe({ hr: "dept_admin" }));
  });
  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
  const loads = () => calls().filter((c) => c === LIST).length;
  const pending = () =>
    doc("d1", "a.pdf", { index_status: null }, { status: "processing", checks: checks("pending") });

  it("moves from checks to indexed without a reload, then stops asking", async () => {
    const steps = [pending(), doc("d1", "a.pdf", { index_status: "indexing" })];
    backend({ [LIST]: () => Response.json([steps.shift() ?? doc("d1", "a.pdf")]) });
    show({ pollMs: 20, indexPollMs: 20 });
    expect(await screen.findByText("Parsing…")).toBeInTheDocument();
    expect(await screen.findByText("Indexed, 7 chunks")).toBeInTheDocument();
    const after = loads();
    await wait(80);
    expect(loads()).toBe(after);
  });

  it("keeps asking after a network failure", async () => {
    let n = 0;
    backend({
      [LIST]: () => {
        n += 1;
        if (n === 2) throw new TypeError("offline");
        return Response.json([n === 1 ? pending() : doc("d1", "a.pdf")]);
      },
    });
    show({ pollMs: 10 });
    expect(await screen.findByText("Indexed, 7 chunks")).toBeInTheDocument();
  });

  it("gives up after the timeout, and stops when the page is left", async () => {
    backend({ [LIST]: () => Response.json([pending()]) });
    const { unmount } = show({ pollMs: 10, timeoutMs: 40 });
    expect(await screen.findByText("Still processing; check later")).toBeInTheDocument();
    const after = loads();
    await wait(50);
    expect(loads()).toBe(after);
    unmount();
    show({ pollMs: 10 }).unmount();
    const left = loads();
    await wait(40);
    expect(loads()).toBe(left);
  });
});

describe("delete (FR-WEBUPLOAD-09)", () => {
  const DELETE = "DELETE /api/documents/d1";
  const ask = async (reply: () => Response | Promise<Response>) => {
    let gone = false;
    backend({
      [LIST]: () => Response.json(gone ? [] : [doc("d1", "old.pdf")]),
      [DELETE]: async () => {
        const resp = await reply();
        gone = resp.ok;
        return resp;
      },
    });
    show();
    await click("Delete old.pdf");
    expect(calls()).not.toContain(DELETE);
  };

  it("asks first, then removes the row", async () => {
    await ask(() => new Response(null, { status: 204 }));
    await click("Delete document");
    expect(await screen.findByText("old.pdf deleted.")).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: "old.pdf" })).toBeNull();
  });

  it("cancel keeps the document", async () => {
    await ask(() => new Response(null, { status: 204 }));
    await click("Cancel");
    expect(calls()).not.toContain(DELETE);
    expect(await row("old.pdf")).toBeInTheDocument();
  });

  it.each([
    [() => new Response(null, { status: 403 }), /not allowed to delete/],
    [() => Promise.reject(new TypeError("offline")), /Could not reach the server/],
  ])("a failed delete says why and keeps the row", async (reply, text) => {
    await ask(reply);
    await click("Delete document");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(await row("old.pdf")).toBeInTheDocument();
  });

  it("a contributor sees no delete button", async () => {
    access.value = accessValue(memberMe({ hr: "contributor" }));
    backend({ [LIST]: () => Response.json([doc("d1", "old.pdf")]) });
    show();
    await row("old.pdf");
    expect(screen.queryByRole("button", { name: "Delete old.pdf" })).toBeNull();
  });
});
