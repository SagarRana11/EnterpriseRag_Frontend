import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  access,
  asSuper,
  backend,
  bodyOf,
  calls,
  click,
  dept,
  reset,
  type Routes,
} from "@/components/documents/test-page";
import { accessValue, memberMe } from "@/lib/access/test-access";
import type { AuditEntry, Policy, Rule } from "@/lib/privacy/types";

import { PrivacyPage } from "./privacy-page";

vi.mock("@/components/auth/session-provider", async () => {
  const { session } = await import("@/components/documents/test-page");
  return { useSession: () => session };
});
vi.mock("@/components/access/access-provider", async () => {
  const { access } = await import("@/components/documents/test-page");
  return { useAccess: () => access.value };
});

const GEN = { id: "c-gen", name: "General", enabled: true, general: true };
const HR = { id: "c-hr", name: "HR files", enabled: true, general: false };
const RULES: Rule[] = [
  { entity: "IN_PAN", label: null, action: "tag" },
  { entity: "PERSON", label: null, action: "tag" },
  { entity: "PERSON", label: "employee", action: "keep" },
];
const policy = (level: Policy["level"], version: number, rules = RULES): Policy => ({
  level,
  category_id: null,
  version,
  rules,
  locks: level === "platform" ? { IN_PAN: "partial" } : {},
  created_by: version ? "u1" : null,
  created_at: version ? "2026-12-30T10:00:00Z" : null,
});
const view = (p: Policy, cloud: string[] = []) => ({
  policy: p,
  entities: [
    { entity: "IN_PAN", partial: true, locked: "partial" },
    { entity: "PERSON", partial: false, locked: null },
  ],
  cloud_providers: cloud,
});
const entry = (id: string, over: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  at: "2026-12-30T10:00:00Z",
  user_id: "u1",
  kind: "viewed",
  review_id: "r",
  document_id: "d1",
  refs: {},
  ...over,
});
const P = "/api/privacy";
const base: Routes = {
  [`GET ${P}/categories`]: () => Response.json([GEN, HR]),
  "GET /api/admin/users": () => Response.json([{ id: "u1", email: "boss@example.com" }]),
  "GET /api/documents": () => Response.json([{ id: "d1", title: "Staff.pdf" }]),
  [`GET ${P}/overview`]: () =>
    Response.json({
      by_type: [
        { entity: "PERSON", count: 1200, wrong: 3 },
        { entity: "NEW_TYPE", count: 2, wrong: 0 },
      ],
      by_category: { "c-hr": 9, "c-gone": 1 },
      by_department: { hr: 10 },
      detections: 1202,
      wrong_share: 0.025,
      missed_marks: 4,
      waiting: 5,
      overdue: 1,
      outdated: 6,
    }),
  [`GET ${P}/policies/platform`]: () => Response.json(view(policy("platform", 2))),
  [`GET ${P}/policies/platform/versions`]: () =>
    Response.json([policy("platform", 2), policy("platform", 1), policy("platform", 0)]),
  [`GET ${P}/policies/platform?version=1`]: () =>
    Response.json(view(policy("platform", 1, [{ ...RULES[0], action: "alias" }, RULES[1]]))),
  [`GET ${P}/policies/organisation`]: () => Response.json(view(policy("organisation", 0, []))),
  [`GET ${P}/policies/organisation/versions`]: () => Response.json([policy("organisation", 0)]),
};
const show = (over: Routes = {}) => {
  backend({ ...base, ...over });
  render(<PrivacyPage />);
};
const tab = async (name: string) => fireEvent.click(await screen.findByRole("tab", { name }));
const choose = async (label: string, value: string) =>
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
const sent = (call: string) => JSON.parse(String(bodyOf(call)));

beforeEach(() => {
  reset();
  asSuper(dept("hr", "HR"));
});
afterEach(() => vi.restoreAllMocks());

it("AC-WEBPII-09: nobody but a Super Admin sees it or asks for it", () => {
  access.value = accessValue(memberMe({ hr: "dept_admin" }));
  show();
  expect(screen.getByText(/Only Super Admins/)).toBeInTheDocument();
  expect(calls()).toEqual([]);
});

it("FR-WEBPII-29: the overview names categories, departments and types", async () => {
  show();
  expect(await screen.findByRole("row", { name: /Person name/ })).toHaveTextContent(/1.?200.*3/);
  expect(screen.getByRole("row", { name: /NEW_TYPE/ })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("row", { name: /HR files/ })).toBeInTheDocument());
  expect(screen.getByRole("row", { name: "HR 10" })).toBeInTheDocument();
  expect(screen.getByRole("row", { name: /Unknown category/ })).toBeInTheDocument();
  expect(screen.getByText("2.5%")).toBeInTheDocument();
});

describe("policies (FR-WEBPII-25 to FR-WEBPII-27)", () => {
  const PUT = `PUT ${P}/policies/platform`;

  it("saves the changed rules on top of the version it started from", async () => {
    show({ [PUT]: () => Response.json(policy("platform", 3)) });
    await tab("Policies");
    await choose("Person name, everyone", "alias");
    await choose("Add a rule for Person name of one group of people", "customer");
    await click("Remove the rule for Person name, employee");
    await click("Save policy");
    expect(screen.getByText(/already indexed do not change/)).toBeInTheDocument();
    await click("Save new version");
    expect(await screen.findByText("Platform policy saved as version 3.")).toBeInTheDocument();
    expect(sent(PUT)).toEqual({
      rules: [
        { entity: "IN_PAN", label: null, action: "tag" },
        { entity: "PERSON", label: null, action: "alias" },
        { entity: "PERSON", label: "customer", action: "alias" },
      ],
      locks: { IN_PAN: "partial" },
      base_version: 2,
    });
    expect(screen.getByRole("button", { name: "Save policy" })).toBeDisabled();
  });

  it("offers no rule weaker than the lock and no partial form where there is none", async () => {
    show();
    await tab("Policies");
    const texts = (label: string) =>
      [...(screen.getByLabelText(label) as HTMLSelectElement).options]
        .filter((o) => !o.disabled)
        .map((o) => o.value);
    await screen.findByLabelText("PAN, everyone");
    expect(texts("PAN, everyone")).toEqual(["partial", "alias", "tag"]);
    expect(texts("Person name, everyone")).toEqual(["keep", "alias", "tag"]);
    expect(texts("Lock of Person name")).toEqual(["", "alias", "tag"]);
  });

  it("a stricter lock takes the weaker rules along", async () => {
    show({ [PUT]: () => Response.json(policy("platform", 3)) });
    await tab("Policies");
    await choose("Lock of Person name", "alias");
    expect(screen.getByLabelText("Person name, employee")).toHaveValue("alias");
    expect(screen.getByLabelText("Person name, everyone")).toHaveValue("tag");
    await click("Save policy");
    await click("Save new version");
    await screen.findByText(/saved as version 3/);
    expect(sent(PUT).locks).toEqual({ IN_PAN: "partial", PERSON: "alias" });
  });

  it("another version in between: the changes stay, and the person decides", async () => {
    let version = 2;
    let puts = 0;
    show({
      [`GET ${P}/policies/platform`]: () =>
        Response.json(view(policy("platform", version, RULES.slice(0, 2)))),
      [PUT]: () => {
        puts += 1;
        version = 3;
        return puts === 1
          ? Response.json({ detail: "version 3 was saved meanwhile" }, { status: 409 })
          : Response.json(policy("platform", 4));
      },
    });
    await tab("Policies");
    await choose("Person name, everyone", "alias");
    await click("Save policy");
    await click("Save new version");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Someone saved a newer version/);
    expect(screen.getByLabelText("Person name, everyone")).toHaveValue("alias");
    await click("Save mine over it");
    expect(await screen.findByText(/saved as version 4/)).toBeInTheDocument();
    const bodies = calls().filter((c) => c === PUT);
    expect(bodies).toHaveLength(2);
    expect(screen.queryByText(/Someone saved a newer version/)).toBeNull();
  });

  it("the other way out drops the changes and shows the newer version", async () => {
    let version = 2;
    show({
      [`GET ${P}/policies/platform`]: () => Response.json(view(policy("platform", version))),
      [PUT]: () => {
        version = 3;
        return Response.json({ detail: "x" }, { status: 409 });
      },
    });
    await tab("Policies");
    await choose("Person name, everyone", "alias");
    await click("Save policy");
    await click("Save new version");
    await click("Drop mine and load the newer one");
    await waitFor(() => expect(screen.getByLabelText("Person name, everyone")).toHaveValue("tag"));
    expect(screen.queryByText(/Someone saved a newer version/)).toBeNull();
  });

  it("an earlier version can be read, not changed", async () => {
    show();
    await tab("Policies");
    await screen.findByRole("option", { name: /Version 1.*boss@example.com/ });
    await choose("Version", "1");
    expect(await screen.findByText(/This is an earlier version/)).toBeInTheDocument();
    expect(screen.getByLabelText("PAN, everyone")).toHaveValue("alias");
    expect(screen.getByLabelText("PAN, everyone")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save policy" })).toBeNull();
  });

  it("the organisation may leave types to the platform, and sees its locks", async () => {
    const ORG = `PUT ${P}/policies/organisation`;
    show({ [ORG]: () => Response.json(policy("organisation", 1)) });
    await tab("Policies");
    await choose("Policy", "organisation");
    const pan = within(await screen.findByRole("listitem", { name: "PAN" }));
    expect(pan.getByText("Locked: at most a part shows")).toBeInTheDocument();
    expect(pan.getByLabelText("PAN, everyone")).toHaveDisplayValue("No rule here");
    await choose("PAN, everyone", "partial");
    await click("Save policy");
    await click("Save new version");
    await screen.findByText(/Organisation policy saved as version 1/);
    expect(sent(ORG)).toEqual({
      rules: [{ entity: "IN_PAN", label: null, action: "partial" }],
      base_version: 0,
    });
  });

  it("General has no rules, and none are asked for", async () => {
    show();
    await tab("Policies");
    await screen.findByRole("option", { name: "General" });
    await choose("Policy", "c-gen");
    expect(screen.getByText(/General has no rules of its own/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save policy" })).toBeNull();
    expect(calls().join()).not.toContain("category_id=c-gen");
  });

  it("FR-WEBPII-26: says which cloud providers get readable values", async () => {
    show({
      [`GET ${P}/policies/platform`]: () =>
        Response.json(view(policy("platform", 2), ["anthropic", "cohere"])),
    });
    await tab("Policies");
    expect(await screen.findByText(/also sent to anthropic and cohere/)).toBeInTheDocument();
  });
});

describe("categories (FR-WEBPII-28)", () => {
  it("adds, renames and turns off; General stays", async () => {
    show({
      [`POST ${P}/categories`]: () => Response.json({}, { status: 201 }),
      [`PATCH ${P}/categories/c-hr`]: () => Response.json(HR),
    });
    await tab("Categories");
    const general = within(await screen.findByRole("listitem", { name: "General" }));
    expect(general.queryByRole("button")).toBeNull();
    fireEvent.change(screen.getByLabelText("New category"), { target: { value: " Tenders " } });
    await click("Add category");
    expect(await screen.findByText(/^Tenders added/)).toBeInTheDocument();
    expect(sent(`POST ${P}/categories`)).toEqual({ name: "Tenders" });
    await click("Turn off");
    expect(await screen.findByText(/HR files is off/)).toBeInTheDocument();
    expect(sent(`PATCH ${P}/categories/c-hr`)).toEqual({ enabled: false });
  });

  it("a name in use is said in the dialog, which stays open", async () => {
    show({
      [`PATCH ${P}/categories/c-hr`]: () =>
        Response.json({ detail: "the name is in use" }, { status: 409 }),
    });
    await tab("Categories");
    await click("Rename");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "General" } });
    await click("Rename category");
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(
      "the name is in use",
    );
  });
});

describe("outdated documents (FR-WEBPII-30)", () => {
  const LIST = `GET ${P}/re-evaluations`;
  const START = `POST ${P}/re-evaluations`;
  const docs = [
    {
      document_id: "d1",
      title: "Old.pdf",
      category_id: "c-hr",
      department_ids: ["hr"],
      reason: "never_reviewed",
      changed_types: [],
    },
    {
      document_id: "d2",
      title: "New.pdf",
      category_id: "c-gen",
      department_ids: ["hr"],
      reason: "policy_changed",
      changed_types: ["PERSON", "IN_PAN"],
    },
  ];

  it("starts the chosen ones and names each that did not start", async () => {
    let list = docs;
    show({
      [LIST]: () => Response.json(list),
      [START]: () => {
        list = [docs[1]];
        return Response.json(
          [
            { document_id: "d1", result: "started" },
            { document_id: "d2", result: "already_waiting" },
          ],
          { status: 202 },
        );
      },
    });
    await tab("Outdated documents");
    expect(await screen.findByRole("listitem", { name: "Old.pdf" })).toHaveTextContent(
      "Never reviewed",
    );
    expect(screen.getByRole("listitem", { name: "New.pdf" })).toHaveTextContent(
      "Rules changed: Person name, PAN",
    );
    fireEvent.click(screen.getByLabelText("Choose all"));
    await click("Review 2 again");
    expect(await screen.findByText(/1 document waits for your review now, 1 not started/)) //
      .toBeInTheDocument();
    expect(sent(START)).toEqual({ document_ids: ["d1", "d2"] });
    expect(await screen.findByRole("listitem", { name: "New.pdf" })).toHaveTextContent(
      /already waits for a review/,
    );
  });

  it("says when the review step is off", async () => {
    show({
      [LIST]: () => Response.json(docs),
      [START]: () => Response.json({ detail: "PII_REVIEW_ENABLED is off" }, { status: 409 }),
    });
    await tab("Outdated documents");
    fireEvent.click(await screen.findByLabelText("Choose Old.pdf"));
    await click("Review 1 again");
    expect(await screen.findByRole("alert")).toHaveTextContent(/review step is switched off/);
  });
});

describe("audit log (FR-WEBPII-31)", () => {
  it("shows names, unknown kinds as sent, and goes on by cursor", async () => {
    show({
      [`GET ${P}/audit`]: () =>
        Response.json({
          entries: [
            entry("1", {
              kind: "decided",
              refs: { what: "exception", entity: "IN_PAN", accepted: true, self_decided: true },
            }),
            entry("4", {
              kind: "policy_saved",
              document_id: null,
              refs: { level: "category", category_id: "c-hr", version: 3 },
            }),
            entry("5", {
              kind: "category_changed",
              document_id: null,
              refs: { category_id: "c-hr", enabled: false, renamed: false },
            }),
            entry("2", { kind: "something_new", user_id: null, document_id: "gone" }),
          ],
          next_cursor: "abc",
        }),
      [`GET ${P}/audit?cursor=abc`]: () =>
        Response.json({ entries: [entry("3")], next_cursor: null }),
    });
    await tab("Audit log");
    const decided = await screen.findByRole("row", { name: /Decided a request/ });
    await waitFor(() => expect(decided).toHaveTextContent(/boss@example.com.*Staff.pdf/));
    expect(decided).toHaveTextContent(/Exception, PAN, accepted, own request/);
    expect(screen.getByRole("row", { name: /Saved a policy/ })).toHaveTextContent(
      "HR files, version 3",
    );
    expect(screen.getByRole("row", { name: /Changed a category/ })).toHaveTextContent(
      "HR files, turned off",
    );
    expect(screen.getByRole("row", { name: /something_new/ })).toHaveTextContent(
      /System.*Deleted document/,
    );
    await click("Show more");
    expect(await screen.findByRole("row", { name: /Opened the text/ })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(6);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("filters on the server", async () => {
    show({
      [`GET ${P}/audit`]: () => Response.json({ entries: [entry("1")], next_cursor: null }),
      [`GET ${P}/audit?kind=approved&user_id=u1`]: () =>
        Response.json({ entries: [], next_cursor: null }),
    });
    await tab("Audit log");
    await screen.findByRole("option", { name: "boss@example.com" });
    await choose("What", "approved");
    await choose("Person", "u1");
    expect(await screen.findByText("Nothing recorded for this choice")).toBeInTheDocument();
  });
});
