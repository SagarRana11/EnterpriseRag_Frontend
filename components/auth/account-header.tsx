"use client";

import styles from "./auth.module.css";
import home from "./home.module.css";
import { useSession } from "./session-provider";

// FR-WEBAUTH-09: who is signed in, with sign-out.
export function AccountHeader() {
  const { user, logout } = useSession();
  return (
    <>
      <header className={home.header}>
        <h1>EnterpriseRag</h1>
        <button className={styles.secondary} type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </header>
      <p className={home.who}>
        Signed in as <strong>{user?.email}</strong> ({user?.role})
      </p>
    </>
  );
}
