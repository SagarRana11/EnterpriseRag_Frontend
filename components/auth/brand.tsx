import styles from "./auth.module.css";

export function Brand() {
  return (
    <div className={styles.brand}>
      <span className={styles.logo} aria-hidden="true">
        E
      </span>
      EnterpriseRag
    </div>
  );
}
