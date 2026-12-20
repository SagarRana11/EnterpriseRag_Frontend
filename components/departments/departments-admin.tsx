"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import auth from "@/components/auth/auth.module.css";
import home from "@/components/auth/home.module.css";
import { useSession } from "@/components/auth/session-provider";
import { isSuperAdmin } from "@/lib/access/ability";
import type { Department } from "@/lib/access/tags";

import styles from "./departments.module.css";

type Role = "dept_admin" | "contributor" | "viewer";
interface Member {
  user_id: string;
  department_id: string;
  role: Role;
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
    // Deferred like drive-admin: state changes only in async callbacks.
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

  const rename = (d: Department) => {
    const next = window.prompt(`New name for ${d.name}`, d.name)?.trim();
    if (!next || next === d.name) return;
    void act(
      `/api/admin/departments/${d.id}`,
      { method: "PATCH", body: JSON.stringify({ name: next }) },
      "Renamed.",
      "Could not rename.",
    );
  };

  const archive = (d: Department) =>
    void act(
      `/api/admin/departments/${d.id}/archive`,
      { method: "POST" },
      `${d.name} archived.`,
      "Could not archive.",
    );

  // FR-ACC-16: two steps; the owner types the name before the token is sent back.
  const purge = async (d: Department) => {
    // Ask first, so a cancelled purge leaves no confirm token on the server.
    const typed = window.prompt(`Purge deletes ${d.name} for good. Type its name to confirm.`);
    if (typed !== d.name) return setNotice({ kind: "error", text: "Purge cancelled." });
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

  if (access.status === "loading") return <p role="status">Loading…</p>;
  if (access.status === "error")
    return <p role="alert">Could not load your permissions. Reload the page to try again.</p>;
  if (!superAdmin && managed.length === 0 && departments.length > 0) {
    return (
      <section className={home.panel}>
        <p className={styles.muted}>Only Super Admins and Dept Admins manage departments.</p>
      </section>
    );
  }

  return (
    <div className={styles.stack}>
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={notice.kind === "error" ? auth.error : styles.ok}
        >
          {notice.text}
        </p>
      )}
      {superAdmin && (
        <form
          className={`${home.panel} ${styles.row}`}
          onSubmit={create}
          aria-label="Create department"
        >
          <label className={auth.field}>
            New department
            <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className={auth.button} type="submit">
            Create
          </button>
        </form>
      )}
      <section className={home.panel} aria-label="Departments">
        <ul className={styles.list}>
          {managed.map((d) => (
            <li key={d.id} className={styles.item}>
              <button
                type="button"
                className={selected === d.id ? styles.selected : styles.link}
                onClick={() => setSelected(selected === d.id ? null : d.id)}
              >
                {d.name}
              </button>
              <span className={styles.muted}>
                {d.status}
                {d.kind !== "normal" && " · system"}
              </span>
              {superAdmin && d.kind === "normal" && d.status !== "archived" && (
                <span className={styles.actions}>
                  <button type="button" className={auth.secondary} onClick={() => rename(d)}>
                    Rename
                  </button>
                  <button type="button" className={auth.secondary} onClick={() => archive(d)}>
                    Archive
                  </button>
                </span>
              )}
              {superAdmin && d.kind === "normal" && d.status === "archived" && (
                <button type="button" className={auth.secondary} onClick={() => void purge(d)}>
                  Purge
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {selected && (
        <Members
          key={selected}
          departmentId={selected}
          name={managed.find((d) => d.id === selected)?.name ?? ""}
          canMakeAdmin={superAdmin}
          notify={setNotice}
        />
      )}
    </div>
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

  return (
    <section className={home.panel} aria-label={`Members of ${name}`}>
      <h2 className={styles.title}>Members of {name}</h2>
      <div className={styles.row}>
        <label className={auth.field}>
          Find user by email
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="at least 2 characters"
          />
        </label>
        <label className={auth.field}>
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_TEXT[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.trim().length >= 2 && hits.length > 0 && (
        <ul className={styles.list} aria-label="Matching users">
          {hits.map((u) => (
            <li key={u.id} className={styles.item}>
              <span>{u.email}</span>
              <button
                type="button"
                className={auth.secondary}
                onClick={() => void setMember(u.id, role)}
              >
                Add as {ROLE_TEXT[role]}
              </button>
            </li>
          ))}
        </ul>
      )}
      {members === null ? (
        <p className={styles.muted}>Loading members…</p>
      ) : members.length === 0 ? (
        <p className={styles.muted}>No members yet.</p>
      ) : (
        <ul className={styles.list} aria-label="Members">
          {members.map((m) => (
            <li key={m.user_id} className={styles.item}>
              <span>{emails[m.user_id] ?? m.user_id}</span>
              {m.role === "dept_admin" && !canMakeAdmin ? (
                <span className={styles.muted}>{ROLE_TEXT[m.role]}</span>
              ) : (
                <select
                  aria-label={`Role of ${emails[m.user_id] ?? m.user_id}`}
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
                  className={auth.secondary}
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
