"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";
import type { Department } from "@/lib/access/tags";

import styles from "./departments.module.css";

type Role = "dept_admin" | "contributor" | "viewer";
interface Member {
  user_id: string;
  department_id: string;
  role: Role;
  email?: string; // not sent by the backend yet (TD-0057); used as soon as it is
}
interface UserRef {
  id: string;
  email: string;
}

const ROLE_TEXT: Record<Role, string> = {
  dept_admin: "Dept Admin",
  contributor: "Contributor",
  viewer: "Viewer",
};

// Backend policy.csv (BR-ACC-01), in plain words.
const ROLE_HELP: Record<Role, string> = {
  viewer: "Reads public and internal documents.",
  contributor: "Also adds public and internal documents.",
  dept_admin: "Reads and adds everything, and manages access and members.",
};

const SYSTEM_TEXT: Partial<Record<Department["kind"], string>> = {
  org_wide: "Public documents everyone can read",
  unassigned: "Documents waiting for a department",
};

type Pending = { action: "rename" | "archive" | "purge"; department: Department } | null;

// Backend DepartmentIn.slug: lowercase words joined by single hyphens.
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

async function detail(resp: Response, fallback: string): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // Not JSON: use the fallback.
  }
  if (resp.status === 403) return "You are not allowed to do that.";
  if (resp.status === 429) return "Too many lookups; wait a minute.";
  return fallback;
}

// FR-WEBACC-05/06: Super Admin manages departments; Super Admin and Dept Admins manage members.
export function DepartmentsAdmin() {
  const { authFetch } = useSession();
  const access = useAccess();
  const superAdmin = isSuperAdmin(access.me);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<Pending>(null);

  // A Dept Admin sees only the departments they administer (backend _require_member_admin).
  const managed = superAdmin
    ? departments
    : departments.filter((d) =>
        access.me?.departments.some((m) => m.id === d.id && m.role === "dept_admin"),
      );

  const load = useCallback(async () => {
    const resp = await authFetch("/api/departments");
    if (resp.ok) setDepartments((await resp.json()) as Department[]);
    else setNotice({ kind: "error", text: "Could not load departments." });
  }, [authFetch]);

  useEffect(() => {
    if (access.status !== "ready") return;
    // Deferred like the documents list: state changes only in async callbacks.
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [access.status, load]);

  const act = async (url: string, init: RequestInit, ok: string, fallback: string) => {
    const resp = await authFetch(url, {
      ...init,
      headers: { "content-type": "application/json" },
    });
    setNotice(
      resp.ok ? { kind: "ok", text: ok } : { kind: "error", text: await detail(resp, fallback) },
    );
    if (resp.ok) await load();
    return resp;
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    const slug = slugify(name);
    if (!name.trim() || !slug) return setNotice({ kind: "error", text: "Enter a name." });
    void act(
      "/api/admin/departments",
      { method: "POST", body: JSON.stringify({ name: name.trim(), slug }) },
      `Department ${name.trim()} created.`,
      "Could not create the department.",
    ).then((r) => r.ok && setName(""));
  };

  const rename = (d: Department, next: string) =>
    void act(
      `/api/admin/departments/${d.id}`,
      { method: "PATCH", body: JSON.stringify({ name: next }) },
      "Renamed.",
      "Could not rename.",
    );

  const archive = (d: Department) =>
    void act(
      `/api/admin/departments/${d.id}/archive`,
      { method: "POST" },
      `${d.name} archived.`,
      "Could not archive.",
    );

  // FR-ACC-16: two steps. The dialog asks for the name first, so a cancelled purge leaves no
  // confirm token on the server.
  const purge = async (d: Department) => {
    const resp = await authFetch(`/api/admin/departments/${d.id}/purge`, { method: "POST" });
    if (!resp.ok) {
      return setNotice({ kind: "error", text: await detail(resp, "Could not start the purge.") });
    }
    const { confirm_token } = (await resp.json()) as { confirm_token: string };
    await act(
      `/api/admin/departments/${d.id}/purge/confirm`,
      { method: "POST", body: JSON.stringify({ confirm_token }) },
      `${d.name} purged.`,
      "Could not purge.",
    );
  };

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!superAdmin && managed.length === 0 && departments.length > 0) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Only Super Admins and Dept Admins manage departments.</p>
      </div>
    );
  }

  // The first department is open until another is chosen.
  const current = managed.find((d) => d.id === selected) ?? managed[0];
  const finish = (action: () => void) => {
    setPending(null);
    action();
  };

  return (
    <div className={styles.page}>
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={notice.kind === "error" ? ui.alert : ui.success}
        >
          {notice.text}
        </p>
      )}
      <div className={styles.columns}>
        <section aria-label="Departments" className={styles.master}>
          {superAdmin && (
            <form className={styles.create} onSubmit={create} aria-label="Create department">
              <label className={ui.field}>
                New department
                <input
                  className={ui.input}
                  value={name}
                  maxLength={200}
                  placeholder="Risk and Compliance"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button className={ui.button} type="submit">
                Create
              </button>
            </form>
          )}
          <ul className={styles.list}>
            {managed.map((d) => (
              <li key={d.id} className={styles.item} data-current={d.id === current?.id}>
                <div className={styles.itemText}>
                  <button
                    type="button"
                    className={styles.open}
                    aria-current={d.id === current?.id ? "true" : undefined}
                    onClick={() => setSelected(d.id)}
                  >
                    {d.name}
                  </button>
                  {SYSTEM_TEXT[d.kind] && <span className={ui.muted}>{SYSTEM_TEXT[d.kind]}</span>}
                </div>
                {superAdmin && d.kind === "normal" && d.status !== "archived" && (
                  <span className={styles.actions}>
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      onClick={() => setPending({ action: "rename", department: d })}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      onClick={() => setPending({ action: "archive", department: d })}
                    >
                      Archive
                    </button>
                  </span>
                )}
                {superAdmin && d.kind === "normal" && d.status === "archived" && (
                  <span className={styles.actions}>
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      onClick={() => setPending({ action: "purge", department: d })}
                    >
                      Purge
                    </button>
                  </span>
                )}
                {d.status !== "active" && (
                  <span className={ui.status} data-tone={d.status === "archived" ? "" : "busy"}>
                    {d.status === "archived" ? "Archived" : "Setting up"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
        {current && (
          <Members
            key={current.id}
            departmentId={current.id}
            name={current.name}
            canMakeAdmin={superAdmin}
            notify={setNotice}
          />
        )}
      </div>
      {pending?.action === "rename" && (
        <RenameDialog
          department={pending.department}
          onClose={() => setPending(null)}
          onRename={(next) => finish(() => rename(pending.department, next))}
        />
      )}
      {pending?.action === "archive" && (
        <Dialog title={`Archive ${pending.department.name}?`} onClose={() => setPending(null)}>
          <p>
            Its documents stop appearing in search and answers for everyone. Nothing is deleted, but
            a department cannot be brought back from here.
          </p>
          <DialogActions>
            <button type="button" className={ui.ghost} onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.danger}
              onClick={() => finish(() => archive(pending.department))}
            >
              Archive department
            </button>
          </DialogActions>
        </Dialog>
      )}
      {pending?.action === "purge" && (
        <PurgeDialog
          department={pending.department}
          onClose={() => setPending(null)}
          onPurge={() => finish(() => void purge(pending.department))}
        />
      )}
    </div>
  );
}

function RenameDialog({
  department,
  onClose,
  onRename,
}: {
  department: Department;
  onClose: () => void;
  onRename: (name: string) => void;
}) {
  const [value, setValue] = useState(department.name);
  const next = value.trim();
  return (
    <Dialog title={`Rename ${department.name}`} onClose={onClose}>
      <form
        className={styles.dialogForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (next && next !== department.name) onRename(next);
        }}
      >
        <label className={ui.field}>
          Name
          <input
            className={ui.input}
            value={value}
            maxLength={200}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <DialogActions>
          <button type="button" className={ui.ghost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={ui.button} disabled={!next || next === department.name}>
            Save name
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function PurgeDialog({
  department,
  onClose,
  onPurge,
}: {
  department: Department;
  onClose: () => void;
  onPurge: () => void;
}) {
  const [typed, setTyped] = useState("");
  const matches = typed === department.name;
  return (
    <Dialog title={`Purge ${department.name}?`} onClose={onClose}>
      <form
        className={styles.dialogForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (matches) onPurge();
        }}
      >
        <p>
          This removes its members, its search index and every document filed only here. It cannot
          be undone.
        </p>
        <label className={ui.field}>
          Type {department.name} to confirm
          <input
            className={ui.input}
            value={typed}
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        <DialogActions>
          <button type="button" className={ui.ghost} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={ui.danger} disabled={!matches}>
            Purge department
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function Members({
  departmentId,
  name,
  canMakeAdmin,
  notify,
}: {
  departmentId: string;
  name: string;
  canMakeAdmin: boolean;
  notify: (n: { kind: "ok" | "error"; text: string }) => void;
}) {
  const { authFetch } = useSession();
  const [members, setMembers] = useState<Member[] | null>(null);
  // Backend MembershipOut has no email; emails seen in lookups label members (TD-0057).
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<UserRef[]>([]);
  const [role, setRole] = useState<Role>("viewer");
  const base = `/api/departments/${departmentId}/members`;
  const roles: Role[] = canMakeAdmin
    ? ["viewer", "contributor", "dept_admin"]
    : ["viewer", "contributor"];

  const load = useCallback(async () => {
    const resp = await authFetch(base);
    if (resp.ok) setMembers((await resp.json()) as Member[]);
    else notify({ kind: "error", text: await detail(resp, "Could not load members.") });
  }, [authFetch, base, notify]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [load]);

  // FR-ULK-02: the backend needs at least 2 characters.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      void (async () => {
        const resp = await authFetch(`/api/users/lookup?q=${encodeURIComponent(q)}`);
        if (!resp.ok) return notify({ kind: "error", text: await detail(resp, "Lookup failed.") });
        const found = (await resp.json()) as UserRef[];
        setHits(found);
        setEmails((e) => ({ ...e, ...Object.fromEntries(found.map((u) => [u.id, u.email])) }));
      })();
    }, 250);
    return () => clearTimeout(timer);
  }, [authFetch, notify, query]);

  const setMember = async (userId: string, next: Role) => {
    const resp = await authFetch(base, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user_id: userId, role: next }),
    });
    if (!resp.ok)
      return notify({ kind: "error", text: await detail(resp, "Could not save the member.") });
    notify({ kind: "ok", text: "Member saved." });
    setQuery("");
    setHits([]);
    await load();
  };

  const remove = async (userId: string) => {
    const resp = await authFetch(`${base}/${userId}`, { method: "DELETE" });
    if (!resp.ok)
      return notify({ kind: "error", text: await detail(resp, "Could not remove the member.") });
    notify({ kind: "ok", text: "Member removed." });
    await load();
  };

  const label = (m: Member) => m.email ?? emails[m.user_id] ?? m.user_id;
  const searching = query.trim().length >= 2;
  return (
    <section className={styles.members} aria-label={`Members of ${name}`}>
      <div className={ui.sectionHead}>
        <h2>
          {name}
          <span className={ui.count}>
            {members && (members.length === 1 ? "1 member" : `${members.length} members`)}
          </span>
        </h2>
      </div>
      <div className={styles.add}>
        <label className={ui.field}>
          Find user by email
          <input
            className={ui.input}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="First letters of their email"
          />
        </label>
        <label className={ui.field}>
          Role
          <select
            className={ui.input}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_TEXT[r]}
              </option>
            ))}
          </select>
        </label>
        <p className={ui.muted}>{ROLE_HELP[role]}</p>
        {searching && hits.length > 0 && (
          <ul className={styles.hits} aria-label="Matching users">
            {hits.map((u) => (
              <li key={u.id}>
                <span className={styles.who}>{u.email}</span>
                <button
                  type="button"
                  className={`${ui.secondary} ${ui.small}`}
                  onClick={() => void setMember(u.id, role)}
                >
                  <Icon name="plus" size={14} />
                  Add as {ROLE_TEXT[role]}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {members === null ? (
        <p className={ui.muted}>Loading members…</p>
      ) : members.length === 0 ? (
        <p className={ui.empty}>
          <strong>No members yet.</strong>
          Find someone above to give them a role here.
        </p>
      ) : (
        <ul className={styles.people} aria-label="Members">
          {members.map((m) => (
            <li key={m.user_id}>
              <span className={styles.avatar} aria-hidden="true">
                {label(m)[0]?.toUpperCase()}
              </span>
              <span className={styles.who}>{label(m)}</span>
              {m.role === "dept_admin" && !canMakeAdmin ? (
                <span className={ui.muted}>{ROLE_TEXT[m.role]}</span>
              ) : (
                <select
                  className={styles.role}
                  aria-label={`Role of ${label(m)}`}
                  value={m.role}
                  onChange={(e) => void setMember(m.user_id, e.target.value as Role)}
                >
                  {(roles.includes(m.role) ? roles : [...roles, m.role]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_TEXT[r]}
                    </option>
                  ))}
                </select>
              )}
              {(canMakeAdmin || m.role !== "dept_admin") && (
                <button
                  type="button"
                  className={`${ui.ghost} ${ui.small}`}
                  onClick={() => void remove(m.user_id)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
