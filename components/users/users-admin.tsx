"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";

import styles from "./users.module.css";

type Role = "admin" | "user";
interface User {
  id: string;
  email: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
}
type Pending = { action: "role" | "active" | "password"; user: User };

// Backend BR-AUTH-04.
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 128;

const ROLE_TEXT: Record<Role, string> = { admin: "Super Admin", user: "Member" };

async function detail(resp: Response, fallback: string): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    // A 422 lists what is wrong with each field.
    if (Array.isArray(body.detail)) {
      const reasons = body.detail.map((d: { msg?: unknown }) => d?.msg);
      const text = reasons.filter((m) => typeof m === "string").join(" ");
      if (text) return text;
    }
  } catch {
    // Not JSON: use the fallback.
  }
  return fallback;
}

// FR-WEBCON-02..05: Super Admins create accounts and control sign-in.
export function UsersAdmin() {
  const { authFetch, user: me } = useSession();
  const access = useAccess();
  const allowed = access.status === "ready" && isSuperAdmin(access.me);
  const [users, setUsers] = useState<User[] | "loading" | "error">("loading");
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("user");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const resp = await authFetch("/api/admin/users");
      if (!resp.ok) throw new Error(String(resp.status));
      const rows = (await resp.json()) as User[];
      setUsers(rows.sort((a, b) => a.email.localeCompare(b.email)));
    } catch {
      setUsers("error");
    }
  }, [authFetch]);

  useEffect(() => {
    if (!allowed) return;
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [allowed, load]);

  async function act(path: string, method: "POST" | "PATCH", body: object, ok: string) {
    setBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch(`/api/admin/users${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!resp.ok) {
        const text = await detail(resp, `That did not work (${resp.status}). Try again.`);
        setNotice({ kind: "error", text });
        return false;
      }
      setNotice({ kind: "ok", text: ok });
      await load();
      return true;
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (await act("", "POST", { email: address, password, role }, `Account ${address} created.`)) {
      setEmail("");
      setPassword("");
      setRole("user");
    }
  }

  async function finish(path: string, method: "POST" | "PATCH", body: object, ok: string) {
    await act(path, method, body, ok);
    setPending(null);
  }

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!allowed) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Admins only.</p>
      </div>
    );
  }

  const target = pending?.user;
  const nextRole: Role = target?.role === "admin" ? "user" : "admin";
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
      <form className={styles.create} aria-label="Create account" onSubmit={(e) => void create(e)}>
        <label className={ui.field}>
          Email
          <input
            className={ui.input}
            type="email"
            required
            value={email}
            autoComplete="off"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <PasswordField value={password} onChange={setPassword} />
        <label className={`${ui.field} ${styles.narrow}`}>
          Account type
          <select
            className={ui.input}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            <option value="user">{ROLE_TEXT.user}</option>
            <option value="admin">{ROLE_TEXT.admin}</option>
          </select>
        </label>
        <button className={ui.button} type="submit" disabled={busy}>
          Create account
        </button>
      </form>
      <p className={ui.muted}>
        People choose their own password at first sign-in. Give members a role in a department on
        the Departments page.
      </p>
      {users === "loading" && (
        <span className={ui.skeleton} style={{ height: "10rem" }} aria-hidden="true" />
      )}
      {users === "error" && (
        <p className={ui.alert} role="alert">
          Could not load the users. Reload to try again.
        </p>
      )}
      {Array.isArray(users) && (
        <ul className={styles.list} aria-label="Users">
          {users.map((u) => (
            <li key={u.id}>
              <span className={styles.who}>{u.email}</span>
              <span className={ui.muted}>{ROLE_TEXT[u.role]}</span>
              <span className={ui.status} data-tone={!u.is_active ? "bad" : ""}>
                {!u.is_active
                  ? "Disabled"
                  : u.must_change_password
                    ? "Has to set a password"
                    : "Active"}
              </span>
              {/* The backend refuses these on your own account (BR-AUTH-03). */}
              {u.id === me?.id ? (
                <span className={ui.muted}>You</span>
              ) : (
                <>
                  {(
                    [
                      ["role", u.role === "admin" ? "Make member" : "Make Super Admin"],
                      ["active", u.is_active ? "Disable" : "Enable"],
                      ["password", "Reset password"],
                    ] as const
                  ).map(([action, label]) => (
                    <button
                      key={action}
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      aria-label={`${label}: ${u.email}`}
                      onClick={() => setPending({ action, user: u })}
                    >
                      {label}
                    </button>
                  ))}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {target && pending.action === "role" && (
        <Confirm
          title={`Make ${target.email} a ${ROLE_TEXT[nextRole]}?`}
          button="Change account type"
          danger={nextRole === "admin"}
          busy={busy}
          onClose={() => setPending(null)}
          onConfirm={() =>
            void finish(`/${target.id}`, "PATCH", { role: nextRole }, `${target.email} changed.`)
          }
        >
          {nextRole === "admin"
            ? "A Super Admin can read every department’s documents, read any conversation and manage every account."
            : "They keep only the department roles they were given."}
        </Confirm>
      )}
      {target && pending.action === "active" && (
        <Confirm
          title={`${target.is_active ? "Disable" : "Enable"} ${target.email}?`}
          button={target.is_active ? "Disable account" : "Enable account"}
          danger={target.is_active}
          busy={busy}
          onClose={() => setPending(null)}
          onConfirm={() =>
            void finish(
              `/${target.id}`,
              "PATCH",
              { is_active: !target.is_active },
              `${target.email} ${target.is_active ? "disabled" : "enabled"}.`,
            )
          }
        >
          {target.is_active
            ? "They cannot sign in, and their sessions end. Their conversations and documents are kept."
            : "They can sign in again with their earlier password and roles."}
        </Confirm>
      )}
      {target && pending.action === "password" && (
        <ResetPassword
          email={target.email}
          busy={busy}
          onClose={() => setPending(null)}
          onReset={(next) =>
            void finish(
              `/${target.id}/reset-password`,
              "POST",
              { password: next },
              `Password of ${target.email} reset.`,
            )
          }
        />
      )}
    </div>
  );
}

function PasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className={ui.field}>
      Temporary password
      {/* Shown as text: the admin has to pass it on, and it works only until first sign-in. */}
      <input
        className={ui.input}
        type="text"
        required
        minLength={MIN_PASSWORD}
        maxLength={MAX_PASSWORD}
        placeholder={`At least ${MIN_PASSWORD} characters`}
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Confirm({
  title,
  children,
  button,
  danger,
  busy,
  onClose,
  onConfirm,
}: {
  title: string;
  children: string;
  button: string;
  danger: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <p>{children}</p>
      <DialogActions>
        <button type="button" className={ui.ghost} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? ui.danger : ui.button}
          disabled={busy}
          onClick={onConfirm}
        >
          {button}
        </button>
      </DialogActions>
    </Dialog>
  );
}

function ResetPassword({
  email,
  busy,
  onClose,
  onReset,
}: {
  email: string;
  busy: boolean;
  onClose: () => void;
  onReset: (password: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <Dialog title={`Reset the password of ${email}?`} onClose={() => !busy && onClose()}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          onReset(value);
        }}
      >
        <p>Their sessions end, and they choose a new password when they sign in with this one.</p>
        <PasswordField value={value} onChange={setValue} />
        <DialogActions>
          <button type="button" className={ui.ghost} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={ui.button} disabled={busy}>
            Reset password
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
