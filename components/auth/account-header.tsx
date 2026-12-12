"use client";

import styles from "./auth.module.css";
import home from "./home.module.css";
import { useSession } from "./session-provider";

// FR-WEBAUTH-09: who is signed in, with sign-out. Pill-shaped page header.
export function AccountHeader({ title = "Home" }: { title?: string }) {
  const { user, logout } = useSession();
  return (
    <header className={home.header}>
      <h1>{title}</h1>
      <div className={home.account}>
        <p className={home.who}>
          Signed in as <strong>{user?.email}</strong> ({user?.role})
        </p>
        <button className={styles.secondary} type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </header>
  );
}
