"use client";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";

import styles from "./account-header.module.css";
import { useSession } from "./session-provider";

// FR-WEBAUTH-09: page title, who is signed in, and sign-out.
export function AccountHeader({
  title = "Home",
  description,
}: {
  title?: string;
  description?: string;
}) {
  const { user, logout } = useSession();
  return (
    <header className={styles.header}>
      <div className={styles.titles}>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className={styles.account}>
        <span className={styles.avatar} aria-hidden="true">
          {user?.email[0]?.toUpperCase()}
        </span>
        <p className={styles.who}>
          <span className={ui.srOnly}>Signed in as </span>
          <strong>{user?.email}</strong>
          <span> ({user?.role})</span>
        </p>
        <button
          className={ui.iconButton}
          type="button"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => void logout()}
        >
          <Icon name="signOut" />
        </button>
      </div>
    </header>
  );
}
