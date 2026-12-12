"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { safeReturnTo } from "@/lib/auth/return-to";

import styles from "./auth.module.css";
import { Brand } from "./brand";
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
    <main className={styles.shell}>
      <section className={styles.card} aria-labelledby="login-title">
        <Brand />
        <h1 id="login-title">Sign in</h1>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <label className={styles.field}>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label className={styles.field}>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className={styles.button} type="submit" disabled={busy || status === "loading"}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className={styles.footnote}>
            Accounts are created by an Admin. Forgot your password? Ask an Admin to reset it.
          </p>
        </form>
      </section>
    </main>
  );
}
