import ui from "@/components/ui/ui.module.css";

import styles from "./access.module.css";

// Shown while /access/me loads, or when it fails: a page never guesses permissions.
export function AccessPending({ status }: { status: "loading" | "error" }) {
  return (
    <div className={styles.pending}>
      {status === "loading" ? (
        <p role="status" className={ui.muted}>
          Loading…
        </p>
      ) : (
        <p role="alert" className={ui.alert}>
          Could not load your permissions. Reload the page to try again.
        </p>
      )}
    </div>
  );
}
