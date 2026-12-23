import type { ReactNode } from "react";

import styles from "./auth.module.css";
import { Brand } from "./brand";

// Sign-in and password screens: form on the left, the product's idea on the right.
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <main className={styles.side}>
        <Brand />
        <div className={styles.center}>{children}</div>
      </main>
      <aside className={styles.scene} aria-hidden="true">
        <div className={styles.page}>
          <p className={styles.pageTitle}>Leave policy</p>
          <span className={styles.line} style={{ width: "94%" }} />
          <span className={styles.line} style={{ width: "88%" }} />
          <span className={styles.line} style={{ width: "61%" }} />
          <p className={styles.passage}>
            <span>
              Part-time staff earn annual leave in proportion to their contracted hours, from their
              first day.
            </span>
          </p>
          <span className={styles.line} style={{ width: "91%" }} />
          <span className={styles.line} style={{ width: "97%" }} />
          <span className={styles.line} style={{ width: "72%" }} />
          <span className={styles.line} style={{ width: "84%" }} />
          <span className={styles.line} style={{ width: "40%" }} />
        </div>
        <div className={styles.exchange}>
          <p className={styles.ask}>Do part-time staff get annual leave?</p>
          <p className={styles.reply}>Yes, in proportion to their hours, from day one.</p>
          <p className={styles.from}>From Leave policy, page 4</p>
        </div>
      </aside>
    </div>
  );
}
