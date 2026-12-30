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
  click,
  dept,
  doc,
  drop,
  file,
  reset,
  row,
  type Routes,
  VER,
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

const LIST = "GET /api/documents";
const POST = "POST /api/documents";
const REVIEWS = "GET /api/privacy/reviews";
const PARSED = `GET /api/documents/d1/versions/${VER}/parsed`;
const CATEGORIES = [
  { id: "c-gen", name: "General", enabled: true, general: true },
  { id: "c-hr", name: "HR files", enabled: true, general: false },
  { id: "c-old", name: "Old kind", enabled: false, general: false },
];
const accepted = () => Response.json({ document_id: "new" }, { status: 202 });
const on: Routes = {
  "GET /api/privacy/settings": () => Response.json({ review_enabled: true }),
  "GET /api/privacy/categories": () => Response.json(CATEGORIES),
  [LIST]: () => Response.json([doc("d1", "Leave.pdf")]),
  [POST]: accepted,
};
const drive: Routes = {
  ...on,
  "GET /api/connectors/gdrive": () =>
    Response.json({ account_email: "me@drive.example", status: "active" }),
  "GET /api/connectors/gdrive/folders": () =>
    Response.json([
      { id: "r1", folder_id: "F1", name: "A", department_ids: ["hr"], classification: "internal" },
      {
        id: "r2",
        folder_id: "F2",
        name: "B",
        department_ids: ["hr"],
        classification: "internal",
        category_id: "c-hr",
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
  "POST /api/connectors/gdrive/folders": () => Response.json({}, { status: 201 }),
};
const show = (timing = {}) => render(<DocumentsPage {...timing} />);
const settle = () => waitFor(() => expect(calls()).toContain("GET /api/privacy/categories"));
const pick = async (id: string) =>
  fireEvent.change(await screen.findByLabelText(/What kind of documents/), {
    target: { value: id },
  });

beforeEach(() => {
  reset();
  asSuper(dept("hr", "HR"), dept("pay", "Payments"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("category of new documents (AC-WEBPII-01)", () => {
  it("a file dropped inside a department is held until a category is chosen", async () => {
    backend(on);
    show();
    await click("HR 1 document");
    await settle();
    drop(file("a.pdf"));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("a.pdf")).toBeInTheDocument();
    const add = dialog.getByRole("button", { name: "Add 1 file to HR" });
    expect(add).toBeDisabled();
    const options = (await dialog.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(["Choose a category", "General", "HR files"]);
    expect(calls()).not.toContain(POST);
    await pick("c-hr");
    fireEvent.click(add);
    await waitFor(() => expect(calls()).toContain(POST));
    expect((bodyOf(POST) as FormData).get("category")).toBe("c-hr");
    expect((bodyOf(POST) as FormData).getAll("departments")).toEqual(["hr"]);
  });

  it("the chosen category survives another choice of department", async () => {
    backend({
      ...on,
      "GET /api/departments": () =>
        Response.json([
          { id: "hr", slug: "hr", name: "HR", kind: "normal", status: "active" },
          { id: "pay", slug: "pay", name: "Payments", kind: "normal", status: "active" },
        ]),
    });
    show();
    await settle();
    drop(file("a.pdf"));
    await pick("c-gen");
    fireEvent.click(await screen.findByLabelText("Payments"));
    await click("Add 1 file to Payments");
    await waitFor(() => expect(calls()).toContain(POST));
    expect((bodyOf(POST) as FormData).get("category")).toBe("c-gen");
  });

  it("an import from Drive and a synced folder send it as well", async () => {
    backend(drive);
    show();
    await click("HR 1 document");
    await settle();
    await click("Add to HR");
    fireEvent.click(screen.getByRole("radio", { name: /From Google Drive/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "New.pdf" }));
    expect(screen.getByRole("button", { name: "Import 1 file to HR" })).toBeDisabled();
    await pick("c-hr");
    await click("Import 1 file to HR");
    const IMPORT = "POST /api/connectors/gdrive/import";
    await waitFor(() => expect(calls()).toContain(IMPORT));
    expect(JSON.parse(String(bodyOf(IMPORT)))).toMatchObject({ category_id: "c-hr" });

    await click("Add to HR");
    fireEvent.click(screen.getByRole("radio", { name: /Sync a Drive folder/ }));
    fireEvent.change(await screen.findByLabelText("Folder ID or URL"), {
      target: { value: "1AbCdEfGhIjKlMnOpQrStUv" },
    });
    expect(screen.getByRole("button", { name: "Add folder" })).toBeDisabled();
    await pick("c-gen");
    await click("Add folder");
    const FOLDER = "POST /api/connectors/gdrive/folders";
    await waitFor(() => expect(calls()).toContain(FOLDER));
    expect(JSON.parse(String(bodyOf(FOLDER)))).toMatchObject({ category_id: "c-gen" });
  });

  it("FR-WEBPII-07: synced folders name their category, General when there is none", async () => {
    backend(drive);
    show();
    await settle();
    fireEvent.click(await screen.findByRole("tab", { name: /Synced folders/ }));
    expect(await screen.findByText(/Category: General/)).toBeInTheDocument();
    expect(screen.getByText(/Category: HR files/)).toBeInTheDocument();
  });

  it("AC-WEBPII-02: an older backend is not asked for categories, and a drop goes at once", async () => {
    backend({ ...on, "GET /api/privacy/settings": () => new Response(null, { status: 404 }) });
    show();
    await click("HR 1 document");
    await act(async () => {});
    drop(file("a.pdf"));
    await waitFor(() => expect(calls()).toContain(POST));
    expect((bodyOf(POST) as FormData).has("category")).toBe(false);
    expect(calls()).not.toContain("GET /api/privacy/categories");
  });

  it("when the categories cannot be loaded, nothing is sent and it can be tried again", async () => {
    let fails = true;
    backend({
      ...on,
      "GET /api/privacy/categories": () =>
        fails ? new Response(null, { status: 502 }) : Response.json(CATEGORIES),
    });
    show();
    await click("HR 1 document");
    await settle();
    drop(file("a.pdf"));
    expect(await screen.findByText(/Could not load the document categories/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add 1 file to HR" })).toBeDisabled();
    fails = false;
    await click("Try again");
    await pick("c-hr");
    expect(screen.getByRole("button", { name: "Add 1 file to HR" })).toBeEnabled();
  });
});

describe("a document that waits for its review (AC-WEBPII-03)", () => {
  const waiting = (state: string, over: object = {}): Routes => ({
    ...on,
    [LIST]: () =>
      Response.json([
        doc(
          "d1",
          "Leave.pdf",
          { index_status: null, indexed_version: null, ...over },
          { status: "awaiting_review", version: 2, review: { review_id: "r1", state } },
        ),
      ]),
    [REVIEWS]: () => Response.json([{ id: "r1", version_id: VER }]),
  });
  const WRONG = /Parsing…|Still processing|Parsed output unavailable/;

  it.each([
    ["evaluating", "Checking personal data…"],
    ["admin_decision", "Waiting for an admin"],
    ["uploader_review", "Waiting for approval"],
    ["releasing", "Approved, being released…"],
  ])("%s", async (state, text) => {
    backend(waiting(state));
    show({ timeoutMs: 0 });
    expect(await row("Leave.pdf")).toHaveTextContent(text);
    expect(document.body).not.toHaveTextContent(WRONG);
  });

  it("asks for the list again only while something runs", async () => {
    vi.useFakeTimers();
    const lists = () => calls().filter((c) => c === LIST).length;
    access.value = accessValue(memberMe({ hr: "contributor" }));
    // Effects run when an act ends, so time moves in small steps.
    const wait = async () => {
      for (let i = 0; i < 10; i++) await act(() => vi.advanceTimersByTimeAsync(100));
    };
    backend(waiting("releasing"));
    const running = show({ pollMs: 100, indexPollMs: 100 });
    await wait();
    expect(lists()).toBeGreaterThan(5);
    running.unmount();
    const before = lists();
    backend(waiting("uploader_review"));
    show({ pollMs: 100, indexPollMs: 100 });
    await wait();
    expect(lists()).toBe(before + 1);
  });

  it("says that an earlier version stays searchable", async () => {
    backend(waiting("uploader_review", { index_status: "indexed", indexed_version: 1 }));
    show();
    expect(await row("Leave.pdf")).toHaveTextContent("Version 1 stays searchable until then.");
  });

  it("the open document waits for approval and does not ask for the text", async () => {
    backend(waiting("uploader_review"));
    show();
    await click("Open Leave.pdf");
    expect(
      await screen.findByText(/shows here once its personal data is reviewed and approved/),
    ).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Open review" })).toHaveAttribute(
      "href",
      "/reviews?open=r1",
    );
    expect(document.body).not.toHaveTextContent(WRONG);
    expect(calls()).not.toContain(PARSED);
  });

  it("AC-WEBPII-04: who is not a reviewer sees the state without a link", async () => {
    backend({ ...waiting("uploader_review"), [REVIEWS]: () => Response.json([]) });
    show();
    expect(await row("Leave.pdf")).toHaveTextContent("Waiting for approval");
    await waitFor(() => expect(calls()).toContain(REVIEWS));
    expect(screen.queryByRole("link", { name: /Open review/ })).toBeNull();
  });
});

it("FR-WEBPII-11: releasing a held document says that the review comes next", async () => {
  let status = "quarantined";
  backend({
    ...on,
    [LIST]: () =>
      Response.json([
        doc("d1", "Leave.pdf", { index_status: null }, { status, injection_risk: "malicious" }),
      ]),
    [`POST /api/documents/d1/versions/${VER}/quarantine-decision`]: () => {
      status = "awaiting_review";
      return Response.json({ id: VER, status });
    },
  });
  show();
  await click("Open Leave.pdf");
  await settle();
  await click("Approve Leave.pdf");
  expect(await screen.findByText(/personal data is reviewed next/)).toBeInTheDocument();
  await click("Approve");
  expect(await screen.findByText(/The review of its personal data comes next/)).toBeVisible();
});
