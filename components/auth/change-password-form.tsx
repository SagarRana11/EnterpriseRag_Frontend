"use client";

import { useState, type FormEvent } from "react";

import ui from "@/components/ui/ui.module.css";

import { AuthLayout } from "./auth-layout";
import styles from "./auth.module.css";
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
    <AuthLayout>
      <section aria-labelledby="change-title">
        <h1 id="change-title">Change your password</h1>
        <p className={styles.lead}>Your password is temporary. Set a new one to continue.</p>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
          )}
          <label className={ui.field}>
            Current password
            <input
              className={ui.input}
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label className={ui.field}>
            New password
            <input
              className={ui.input}
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              aria-describedby="password-rule"
              required
            />
          </label>
          <p id="password-rule" className={ui.muted}>
            Use 12 to 128 characters.
          </p>
          <label className={ui.field}>
            Confirm new password
            <input
              className={ui.input}
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
            />
          </label>
          <button className={styles.submit} type="submit" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
          <button className={ui.ghost} type="button" onClick={() => void logout()}>
            Sign out
          </button>
        </form>
      </section>
    </AuthLayout>
  );
}
