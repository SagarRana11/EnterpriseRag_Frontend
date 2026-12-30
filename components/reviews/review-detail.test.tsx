import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { access, calls, go, reset, session } from "@/components/documents/test-page";
import { accessValue, memberMe } from "@/lib/access/test-access";

import { ReviewsPage } from "./reviews-page";
import {
  ADMIN,
  button,
  correction,
  detection,
  hold,
  ME,
  pan,
  part,
  R,
  request,
  resetWorld,
  TEXT,
  world,
} from "./test-review";

vi.mock("next/navigation", async () => ({
  useSearchParams: (await import("@/components/documents/test-page")).useSearchParams,
}));
vi.mock("@/components/auth/session-provider", async () => {
  const { session } = await import("@/components/documents/test-page");
  return { useSession: () => ({ authFetch: session.authFetch, user: { id: "u-me" } }) };
});
vi.mock("@/components/access/access-provider", async () => {
  const { access } = await import("@/components/documents/test-page");
  return { useAccess: () => access.value };
});

beforeEach(() => {
  reset();
  resetWorld();
  access.value = accessValue(memberMe({ hr: "contributor" }));
  go(`open=${R}`);
});
afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const show = (pollMs?: number) => render(<ReviewsPage pollMs={pollMs} />);
const found = (name: string | RegExp) => screen.findByRole("button", { name });
const NAME = /^Person name: Asha Rao/;
const card = () => within(screen.getByRole("region", { name: "Selected detection" }));

// Selects `value` in the text, as a person does with the mouse.
function select(value: string, holder = document.querySelector("[data-at]")!) {
  const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const from = holder.textContent!.indexOf(value);
  let seen = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const length = n.textContent!.length;
    const inside = (p: number) => p >= seen && p <= seen + length;
    if (inside(from)) range.setStart(n, from - seen);
    if (inside(from + value.length)) {
      range.setEnd(n, from + value.length - seen);
      break;
    }
    seen += length;
  }
  act(() => {
    const s = window.getSelection()!;
    s.removeAllRanges();
    s.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

describe("reading a review (FR-WEBPII-14, FR-WEBPII-15)", () => {
  it("AC-WEBPII-05: highlights exactly the value behind an emoji, and says what happens", async () => {
    show();
    const name = await found(NAME);
    expect(name.textContent).toBe("Asha Rao");
    expect(name).toHaveAccessibleName("Person name: Asha Rao, becomes PERSON_1-A7F3");
    expect(document.querySelector("[data-at]")!.textContent).toBe(TEXT);
    fireEvent.click(name);
    expect(card().getByText("PERSON_1-A7F3")).toBeInTheDocument();
    expect(card().getByText("90% sure: nearby words")).toBeInTheDocument();
    expect(card().getByText("Category policy")).toBeInTheDocument();
  });

  it("shows the text as it will be released", async () => {
    show();
    await button("As released");
    expect(screen.getByText(/Employee PERSON_1-A7F3, PAN <IN_PAN>/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });

  it("a detection opens with the keyboard too", async () => {
    show();
    fireEvent.keyDown(await found(NAME), { key: "Enter" });
    expect(screen.getByRole("region", { name: "Selected detection" })).toBeInTheDocument();
  });

  it("filters the groups on the server", async () => {
    show();
    await found(NAME);
    fireEvent.change(screen.getByLabelText("Filter by type"), { target: { value: "IN_PAN" } });
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Asha Rao/ })).toBeNull());
    expect(calls().at(-1)).toMatch(/groups\?offset=0&limit=50&entity=IN_PAN$/);
  });

  it("BR-WEBPII-02: with nothing found it does not promise that nothing is there", async () => {
    world.parts = [part({ detections: [] })];
    world.review.detections = 0;
    show();
    expect(await screen.findByText(/No personal data was found. The check can miss some/)) //
      .toBeInTheDocument();
  });

  it("AC-WEBPII-11: a long sheet loads page by page, and a group far away is found", async () => {
    world.parts = Array.from({ length: 450 }, (_, i) =>
      part({
        at: "e0",
        offset: i * 100,
        kind: "table",
        text: `row ${i}`,
        sanitized: `row ${i}`,
        detections:
          i === 333
            ? [pan({ start: 0, end: 3, value: "row" })]
            : i === 0
              ? [detection({ start: 0, end: 3, value: "Zero" })]
              : [],
      }),
    );
    show();
    await screen.findByText("row 29");
    expect(document.querySelectorAll("[data-at]")).toHaveLength(30);
    await button("Show more text");
    await waitFor(() => expect(document.querySelectorAll("[data-at]")).toHaveLength(60));

    await button(/^row/);
    await waitFor(() => expect(document.querySelector("[data-at]")).toHaveTextContent("row 333"));
    expect(screen.getByRole("region", { name: "Selected detection" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-at]")).toHaveLength(30);
    await button("Show the text before this");
    expect(await screen.findByText("row 303")).toBeInTheDocument();
  });

  it("never mixes text of two revisions", async () => {
    let asked = 0;
    world.elements = () => {
      asked += 1;
      if (asked === 1)
        return Response.json({ revision: 9, parts: [], total: 0, next_offset: null });
      return Response.json({ revision: 1, parts: world.parts, total: 1, next_offset: null });
    };
    show();
    await found(NAME);
    expect(asked).toBe(2);
  });
});

describe("corrections and marks (FR-WEBPII-16 to FR-WEBPII-20)", () => {
  it("corrects a group, with the revision that was shown", async () => {
    show();
    fireEvent.click(await found(NAME));
    world.answer["POST /corrections"] = () => {
      world.review = {
        ...world.review,
        revision: 2,
        corrections: [correction()],
      };
      world.parts = [
        part({ detections: [detection({ wrong: true, replacement: null, correction_id: "k1" })] }),
      ];
      return Response.json({ revision: 2 });
    };
    await button("Not personal data");
    expect(await screen.findByText("Changed.")).toBeInTheDocument();
    expect(world.sent).toEqual([["POST /corrections", { revision: 1, group: 0, wrong: true }]]);
    expect(card().getByText(/Taken out as no personal data by you/)).toBeInTheDocument();
    fireEvent.click(card().getByRole("button", { name: "Take back" }));
    await waitFor(() => expect(world.sent.at(-1)?.[0]).toBe("DELETE /corrections/k1"));
  });

  it("changes the label of one place or of a table column", async () => {
    world.parts = [part({ detections: [detection({ unit: "e0:2" })] })];
    show();
    fireEvent.click(await found(NAME));
    fireEvent.click(card().getByLabelText("Only this place"));
    fireEvent.change(card().getByLabelText(/Whose data is it/), { target: { value: "customer" } });
    fireEvent.click(card().getByRole("button", { name: "Change" }));
    await screen.findByText("Changed.");
    fireEvent.click(card().getByLabelText("The whole table column"));
    await button("Not personal data");
    await waitFor(() => expect(world.sent).toHaveLength(2));
    expect(world.sent.map(([, body]) => body)).toEqual([
      { revision: 1, detection: 0, label: "customer" },
      { revision: 1, unit: "e0:2", wrong: true },
    ]);
  });

  it("says that an admin decides about a locked type", async () => {
    show();
    fireEvent.click(await found(/^PAN: ABCDE1234F/));
    expect(card().getByText("Locked by the platform")).toBeInTheDocument();
    world.answer["POST /corrections"] = () => {
      world.review = { ...world.review, corrections: [correction({ pending: true })] };
      world.parts = [part({ detections: [detection(), pan({ correction_id: "k1" })] })];
      return Response.json({ revision: 1 });
    };
    await button("Not personal data");
    expect(await screen.findByText(/This type is locked, so an admin has to agree/)) //
      .toBeInTheDocument();
    expect(card().getByText(/An admin has to agree first/)).toBeInTheDocument();
  });

  it("nobody takes back what someone else changed", async () => {
    world.review.corrections = [correction({ user_id: ADMIN, kind: "label", label: "customer" })];
    world.parts = [part({ detections: [detection({ correction_id: "k1" })] })];
    show();
    fireEvent.click(await found(NAME));
    expect(card().getByText(/Set to customer by boss@example.com/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Take back/ })).toBeNull();
  });

  it("AC-WEBPII-05: a mark counts as the backend does, from the start of the place", async () => {
    world.parts = [part({ offset: 500 })];
    show();
    await found(NAME);
    select("Employee");
    const bar = within(await screen.findByRole("region", { name: "Mark selected text" }));
    fireEvent.change(bar.getByLabelText("Type of personal data"), {
      target: { value: "PHONE_NUMBER" },
    });
    fireEvent.click(bar.getByRole("button", { name: "Mark as personal data" }));
    expect(await screen.findByText(/Marked as phone number everywhere/)).toBeInTheDocument();
    // The emoji is one code point but two UTF-16 units.
    expect(world.sent).toEqual([
      ["POST /marks", { revision: 1, at: "e0", start: 502, end: 510, entity: "PHONE_NUMBER" }],
    ]);
  });

  it("marks text that runs into a highlight, and refuses what the backend would refuse", async () => {
    show();
    await found(NAME);
    select("Employee Asha");
    expect(await screen.findByText("“Employee Asha”")).toBeInTheDocument();
    select(",");
    expect(await screen.findByRole("alert")).toHaveTextContent("at least two letters or digits");
    expect(screen.queryByRole("button", { name: "Mark as personal data" })).toBeNull();
  });

  it("refuses a selection over two places", async () => {
    world.parts = [part(), part({ at: "e1", text: "Second", detections: [] })];
    show();
    await found(NAME);
    const [a, b] = document.querySelectorAll("[data-at]");
    act(() => {
      window.getSelection()!.setBaseAndExtent(a.firstChild!, 0, b.firstChild!, 4);
      document.dispatchEvent(new Event("selectionchange"));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("inside one table cell");
  });

  it("takes a triple click, which ends at the start of the next block", async () => {
    world.parts = [part({ detections: [] }), part({ at: "e1", text: "Second", detections: [] })];
    show();
    await screen.findByText("Second");
    const [a, b] = document.querySelectorAll("[data-at]");
    act(() => {
      window.getSelection()!.setBaseAndExtent(a.firstChild!, 0, b, 0);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await button("Mark as personal data");
    await waitFor(() =>
      expect(world.sent[0][1]).toMatchObject({ at: "e0", start: 0, end: [...TEXT].length }),
    );
  });

  it("changing the category checks the document again and waits for it (FR-WEBPII-22)", async () => {
    show(20);
    const select = await screen.findByLabelText("Category");
    expect([...(select as HTMLSelectElement).options].map((o) => o.text)).toEqual([
      "General",
      "HR files",
    ]);
    world.answer["PUT /category"] = () => {
      world.review = { ...world.review, state: "evaluating", revision: 2, can_edit: false };
      return Response.json({ revision: 2 });
    };
    fireEvent.change(select, { target: { value: "c-gen" } });
    expect(await screen.findByText(/The document is being checked/)).toBeInTheDocument();
    expect(world.sent[0]).toEqual(["PUT /category", { revision: 1, category_id: "c-gen" }]);
    world.review = { ...world.review, state: "uploader_review", can_edit: true };
    expect(await found(NAME)).toBeInTheDocument();
  });
});

describe("approve and reject (FR-WEBPII-24)", () => {
  it("approves the revision shown, then follows the release", async () => {
    show(20);
    await button("Approve");
    expect(screen.getByText(/What the check did not find stays readable/)).toBeInTheDocument();
    world.answer["POST /approve"] = () => {
      world.review = { ...world.review, state: "releasing", can_edit: false, can_approve: false };
      return Response.json({ state: "releasing" }, { status: 202 });
    };
    await button("Approve document");
    expect(await screen.findByText("Approved, being released…")).toBeInTheDocument();
    expect(world.sent).toEqual([["POST /approve", { revision: 1 }]]);
    world.review = { ...world.review, state: "released" };
    world.elements = () => Response.json({ detail: "the review is closed" }, { status: 403 });
    expect(await screen.findByText("This document was approved")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open it" })).toHaveAttribute(
      "href",
      "/documents?open=d1",
    );
  });

  it("AC-WEBPII-06: an old revision shows the new result and sends nothing more", async () => {
    show();
    await button("Approve");
    world.answer["POST /approve"] = () => {
      world.review = { ...world.review, revision: 2 };
      world.parts = [part({ detections: [pan()] })];
      return Response.json({ detail: "the review is at revision 2 now" }, { status: 409 });
    };
    await button("Approve document");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /changed in the meantime, so nothing was done/,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    expect(world.sent).toHaveLength(1);
  });

  it("AC-WEBPII-07: a refusal is explained and the page stays usable", async () => {
    show();
    await button("Approve");
    world.answer["POST /approve"] = () =>
      Response.json({ detail: "somebody else has to approve" }, { status: 403 });
    await button("Approve document");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not possible: somebody else has to approve",
    );
    expect(await found("Approve")).toBeEnabled();
  });

  it("says when somebody approves for the uploader", async () => {
    world.review = { ...world.review, owner_id: "u-x", owner_email: "gone@example.com" };
    show();
    await button("Approve");
    expect(screen.getByText(/in place of gone@example.com/)).toBeInTheDocument();
  });

  it("rejects with a reason", async () => {
    show();
    await button("Reject");
    fireEvent.change(screen.getByLabelText("Reason (optional)"), { target: { value: " Wrong " } });
    world.answer["POST /reject"] = () => {
      world.review = { ...world.review, state: "rejected", can_edit: false, can_approve: false };
      return Response.json({ state: "rejected" });
    };
    await button("Reject document");
    expect(await screen.findByText("This document was rejected")).toBeInTheDocument();
    expect(world.sent).toEqual([["POST /reject", { reason: "Wrong" }]]);
  });

  it("FR-WEBPII-03: shows only what the backend allows", async () => {
    world.review = { ...world.review, can_edit: false, can_approve: false };
    show();
    fireEvent.click(await found(NAME));
    for (const name of ["Approve", "Reject", "Ask an admin", "Not personal data"])
      expect(screen.queryByRole("button", { name })).toBeNull();
    select("Employee");
    expect(screen.queryByRole("region", { name: "Mark selected text" })).toBeNull();
  });
});

describe("a revision the person has not seen (FR-WEBPII-20, FR-WEBPII-21)", () => {
  const filter = () =>
    fireEvent.change(screen.getByLabelText("Filter by type"), { target: { value: "IN_PAN" } });
  const settle = (ms = 30) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
  // Somebody else's change: group 0 is another value now.
  const changed = () => {
    world.review = { ...world.review, revision: 2 };
    world.parts = [part({ detections: [pan({ group: 0 }), detection({ group: 1 })] })];
  };

  it("a correction names the revision of the text on the page", async () => {
    show();
    fireEvent.click(await found(NAME));
    changed();
    hold("/elements");
    filter();
    await settle();
    await button("Not personal data");
    await waitFor(() => expect(world.sent).toHaveLength(1));
    expect(world.sent[0][1]).toEqual({ revision: 1, group: 0, wrong: true });
  });

  it("an open question keeps the revision it was asked for", async () => {
    show();
    await found(NAME);
    changed();
    const release = hold("/elements");
    filter();
    await button("Approve");
    release();
    await waitFor(() => expect(calls().join()).toContain("entity=IN_PAN"));
    await settle();
    await button("Approve document");
    await waitFor(() => expect(world.sent).toEqual([["POST /approve", { revision: 1 }]]));
  });

  it("without matching text there is no old text and nothing to approve", async () => {
    show();
    await found(NAME);
    world.review = { ...world.review, revision: 2 };
    world.elements = () =>
      Response.json({ revision: 3, parts: world.parts, total: 1, next_offset: null });
    filter();
    expect(await screen.findByText(/Could not load the text/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });
});

describe("requests at the same time", () => {
  const settle = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

  it("groups of the filter before do not get into the new list", async () => {
    const answer = session.authFetch.getMockImplementation()!;
    session.authFetch.mockImplementation(async (url, init) => {
      if (!url.includes("/groups")) return answer(url, init);
      const q = new URLSearchParams(url.split("?")[1]);
      const entity = q.get("entity") ?? "PERSON";
      const from = Number(q.get("offset"));
      if (entity === "IN_PAN") await new Promise((r) => setTimeout(r, from ? 120 : 60));
      const groups = Array.from({ length: 80 }, (_, i) => ({
        ...detection({ group: i, entity, value: `${entity} ${i}` }),
        count: 1,
        first_at: "e0",
      })).slice(from, from + 50);
      return Response.json({ revision: 1, groups, total: 80, next_offset: null });
    });
    show();
    await screen.findByText("PERSON 0");
    fireEvent.change(screen.getByLabelText("Filter by type"), { target: { value: "IN_PAN" } });
    await button(/^Show 30 more/);
    await settle(200);
    expect(screen.getByText("IN_PAN 0")).toBeInTheDocument();
    expect(screen.queryByText(/^PERSON \d/)).toBeNull();
  });

  const rows = (at: number, group = 0) =>
    Array.from({ length: 200 }, (_, i) =>
      part({
        offset: i * 100,
        text: `row ${i}`,
        detections: i === at ? [pan({ group, start: 0, end: 3, value: "row" })] : [],
      }),
    );

  it("scrolls to a chosen group once, not again when more text loads", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      world.parts = rows(80);
      show();
      await screen.findByText("row 29");
      await button(/^row/);
      await screen.findByRole("region", { name: "Selected detection" });
      const before = scroll.mock.calls.length;
      expect(before).toBeGreaterThan(0);
      await button("Show more text");
      await screen.findByText("row 129");
      expect(scroll).toHaveBeenCalledTimes(before);
    } finally {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
  });

  it("a jump stays when the list of groups arrives after it", async () => {
    world.parts = rows(80);
    show();
    await screen.findByText("row 29");
    const release = hold("uncertain=true");
    fireEvent.click(screen.getByLabelText("Uncertain only"));
    await button(/^row/);
    await screen.findByText("row 99");
    release();
    await settle(30);
    expect(screen.getByText("row 99")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Selected detection" })).toBeInTheDocument();
  });

  it("a group number of an older revision opens nothing", async () => {
    world.parts = rows(80);
    show();
    await screen.findByText("row 29");
    world.review = { ...world.review, revision: 2 };
    world.parts = rows(150);
    await button(/^row/);
    expect(await screen.findByText(/Choose the value again/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Selected detection" })).toBeNull();
  });

  it("a group chosen while more text loads is still found", async () => {
    world.parts = Array.from({ length: 90 }, (_, i) =>
      part({
        offset: i * 100,
        text: `row ${i}`,
        detections: i === 80 ? [pan({ start: 0, end: 3, value: "row" })] : [],
      }),
    );
    show();
    await screen.findByText("row 29");
    const release = hold("/elements");
    await button("Show more text");
    await button(/^row/);
    release();
    expect(await screen.findByRole("region", { name: "Selected detection" })).toBeInTheDocument();
  });

  it("taking a mark back does not open the mark that gets its number", async () => {
    const mark = (id: number, value: string, key: string) =>
      detection({
        id,
        group: id,
        value,
        marked: true,
        correction_id: key,
        start: id === 2 ? 2 : 11,
        end: id === 2 ? 10 : 19,
      });
    const kept = correction({ id: "kB", kind: "mark", entity: "PERSON" });
    world.review.corrections = [{ ...kept, id: "kA" }, kept];
    world.parts = [part({ detections: [mark(2, "Employee", "kA"), mark(3, "Asha Rao", "kB")] })];
    show();
    fireEvent.click(await found(/^Person name: Employee/));
    world.answer["DELETE /corrections/kA"] = () => {
      world.review = { ...world.review, revision: 2, corrections: [kept] };
      world.parts = [part({ detections: [{ ...mark(3, "Asha Rao", "kB"), id: 2 }] })];
      return Response.json({ revision: 2 });
    };
    fireEvent.click(card().getByRole("button", { name: "Take back" }));
    await screen.findByText("Taken back.");
    expect(screen.queryByRole("region", { name: "Selected detection" })).toBeNull();
  });
});

describe("requests (FR-WEBPII-19, FR-WEBPII-23)", () => {
  it("asks for an exception about the selected detection; a locked type cannot be kept", async () => {
    show();
    fireEvent.click(await found(/^PAN: ABCDE1234F/));
    await button("Ask for an exception");
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Type of personal data")).toHaveValue("IN_PAN");
    expect(dialog.getByRole("option", { name: "Keep readable" })).toBeDisabled();
    expect(dialog.getByLabelText("What should happen")).toHaveValue("partial");
    expect(dialog.getByRole("button", { name: "Send request" })).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/^Reason/), { target: { value: "Needed for tax" } });
    fireEvent.click(dialog.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Sent. An admin decides next.")).toBeInTheDocument();
    expect(world.sent).toEqual([
      [
        "POST /requests",
        {
          kind: "exception",
          reason: "Needed for tax",
          entity: "IN_PAN",
          label: "employee",
          action: "partial",
        },
      ],
    ]);
  });

  it("keeps the dialog and says why when the request is refused", async () => {
    world.answer["POST /requests"] = () =>
      Response.json({ detail: "IN_PAN is locked" }, { status: 422 });
    show();
    await button("Ask an admin");
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/^Reason/), { target: { value: "Please look" } });
    fireEvent.click(dialog.getByRole("button", { name: "Send request" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("IN_PAN is locked");
  });

  it("the person who asked can withdraw, and does not decide", async () => {
    world.review = {
      ...world.review,
      state: "admin_decision",
      can_approve: false,
      open_requests: 1,
      requests: [request()],
    };
    show();
    const item = within(await screen.findByRole("listitem", { name: "Exception" }));
    expect(item.getByText("Phone number of employee: keep readable")).toBeInTheDocument();
    expect(item.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    fireEvent.click(item.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(world.sent).toEqual([["DELETE /requests/q1", undefined]]));
  });

  it("an admin sees who asked and why, and refuses with a reason", async () => {
    world.review = {
      ...world.review,
      owner_id: "u-x",
      state: "admin_decision",
      can_decide: true,
      can_approve: false,
      open_requests: 1,
      requests: [request({ requested_by: "u-x" })],
      people: { "u-x": "asha@example.com" },
      earlier_exceptions: [{ entity: "PERSON", label: null, action: "keep", reason: null }],
    };
    show();
    const item = within(await screen.findByRole("listitem", { name: "Exception" }));
    expect(item.getByText(/From asha@example.com/)).toBeInTheDocument();
    expect(item.getByText("The list is public")).toBeInTheDocument();
    expect(screen.getByText(/Exceptions of the version before/)).toBeInTheDocument();
    fireEvent.click(item.getByRole("button", { name: "Refuse" }));
    fireEvent.change(screen.getByLabelText("Reason (optional)"), { target: { value: "No" } });
    await button("Refuse request");
    await waitFor(() =>
      expect(world.sent).toEqual([
        ["POST /requests/q1/decide", { accept: false, revision: 1, reason: "No" }],
      ]),
    );
  });

  it("does not lose the open dialog when the text arrives after it", async () => {
    const arrive = hold("/elements");
    world.review = { ...world.review, state: "admin_decision", can_decide: true };
    world.review.requests = [request({ requested_by: "u-x" })];
    show();
    await screen.findByText("Loading the text…");
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    arrive();
    await button("Accept");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("says that accepting uncertain ones opens only what somebody corrected (FR-PII-11)", async () => {
    world.review = { ...world.review, state: "admin_decision", can_decide: true };
    world.review.requests = [request({ kind: "uncertain", entity: null, action: null })];
    world.parts = [part({ detections: [detection({ uncertain: true })] })];
    show();
    fireEvent.click(await found(NAME));
    expect(card().getByText(/first set whose data it is/)).toBeInTheDocument();
    await button("Accept");
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Those that nobody corrected keep the strictest treatment",
    );
  });

  it("a decision keeps the revision it was asked for", async () => {
    world.review = { ...world.review, state: "admin_decision", can_decide: true };
    world.review.requests = [request({ requested_by: "u-x" })];
    show();
    await button("Accept");
    world.review = { ...world.review, revision: 2 };
    fireEvent.change(screen.getByLabelText("Filter by type"), { target: { value: "IN_PAN" } });
    await act(() => new Promise<void>((r) => setTimeout(r, 40)));
    await button("Accept request");
    await waitFor(() => expect(world.sent).toHaveLength(1));
    expect(world.sent[0][1]).toMatchObject({ accept: true, revision: 1 });
  });

  it("AC-WEBPII-07: deciding an own request is refused with the reason", async () => {
    world.review = {
      ...world.review,
      state: "admin_decision",
      can_decide: true,
      requests: [request({ requested_by: ME })],
    };
    world.answer["POST /requests/q1/decide"] = () =>
      Response.json({ detail: "somebody else has to decide your own request" }, { status: 403 });
    show();
    await button("Accept");
    await button("Accept request");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not possible: somebody else has to decide your own request",
    );
  });
});

describe("when there is no text (FR-WEBPII-22)", () => {
  it("offers to check again when the stored text cannot be read", async () => {
    world.elements = () => Response.json({ detail: "cannot be read" }, { status: 409 });
    show();
    expect(await screen.findByText(/stored text of this review cannot be read/)) //
      .toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    await button("Check again");
    await waitFor(() => expect(world.sent[0][0]).toBe("POST /evaluate"));
  });

  it.each([
    ["evaluating", "uploader_review", "Waiting for approval"],
    ["releasing", "released", "Approved"],
  ] as const)("shows the error while %s and still sees how it ends", async (from, to, end) => {
    const error = "It did not work. It is tried again.";
    world.review = { ...world.review, state: from, error, can_edit: false, can_approve: false };
    show(5);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      from === "releasing" ? error : "The check for personal data failed",
    );
    const again = screen.queryByRole("button", { name: "Check again" });
    expect(!!again).toBe(from === "evaluating");
    world.review = { ...world.review, state: to, error: null };
    expect(await screen.findByText(end)).toBeInTheDocument();
  });

  it("says when the review is gone", async () => {
    session.authFetch.mockResolvedValue(new Response(null, { status: 404 }));
    show();
    expect(await screen.findByText(/This review is gone/)).toBeInTheDocument();
    await button("All reviews");
    expect(await screen.findByRole("region", { name: "Waiting reviews" })).toBeInTheDocument();
  });
});

it("FR-WEBPII-02: no value or reason reaches the address or the browser's storage", async () => {
  show();
  fireEvent.click(await found(NAME));
  select("Employee");
  await button("Ask for an exception");
  fireEvent.change(screen.getByLabelText(/^Reason/), { target: { value: "Asha Rao agreed" } });
  await button("Send request");
  await screen.findByText("Sent. An admin decides next.");
  const kept = JSON.stringify({ ...window.sessionStorage, ...window.localStorage });
  expect(calls().join(" ") + window.location.href + kept).not.toMatch(/Asha|Employee/);
});
