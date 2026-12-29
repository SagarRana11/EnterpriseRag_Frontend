"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import ui from "@/components/ui/ui.module.css";
import { safeReturnTo } from "@/lib/auth/return-to";

import { AuthLayout } from "./auth-layout";
import styles from "./auth.module.css";
import { useSession } from "./session-provider";

export function LoginForm() {
  const { status, login } = useSession();
  const router = useRouter();
  const returnTo = safeReturnTo(useSearchParams().get("returnTo"));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "authenticated") router.replace(returnTo);
  }, [status, router, returnTo]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const result = await login(String(data.get("email") ?? ""), String(data.get("password") ?? ""));
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  return (
    <AuthLayout>
      <section aria-labelledby="login-title">
        <h1 id="login-title">Sign in</h1>
        <p className={styles.lead}>Ask your organisation&apos;s documents and check the source.</p>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
          )}
          <label className={ui.field}>
            Email
            <input
              className={ui.input}
              name="email"
              type="email"
              autoComplete="username"
              required
            />
          </label>
          <label className={ui.field}>
            Password
            <input
              className={ui.input}
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button className={styles.submit} type="submit" disabled={busy || status === "loading"}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className={styles.footnote}>
            Accounts are created by an Admin. Forgot your password? Ask an Admin to reset it.
          </p>
        </form>
      </section>
    </AuthLayout>
  );
}
