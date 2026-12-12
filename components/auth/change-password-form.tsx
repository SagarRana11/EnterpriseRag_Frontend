"use client";

import { useState, type FormEvent } from "react";

import styles from "./auth.module.css";
import { Brand } from "./brand";
import { useSession } from "./session-provider";

// FR-WEBAUTH-07: shown instead of every page while must_change_password is set.
export function ChangePasswordForm() {
  const { changePassword, logout } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const current = String(data.get("current") ?? "");
    const next = String(data.get("next") ?? "");
    if (next !== String(data.get("confirm") ?? "")) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await changePassword(current, next);
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  return (
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="change-title">
        <Brand />
        <h1 id="change-title">Change your password</h1>
        <p className={styles.hint}>Your password is temporary. Set a new one to continue.</p>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <label className={styles.field}>
            Current password
            <input name="current" type="password" autoComplete="current-password" required />
          </label>
          <label className={styles.field}>
            New password
            <input
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <label className={styles.field}>
            Confirm new password
            <input name="confirm" type="password" autoComplete="new-password" required />
          </label>
          <button className={styles.button} type="submit" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
          <button className={styles.secondary} type="button" onClick={() => void logout()}>
            Sign out
          </button>
        </form>
      </section>
    </main>
  );
}
