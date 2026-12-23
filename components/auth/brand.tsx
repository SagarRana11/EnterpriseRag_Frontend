import styles from "./brand.module.css";

// A page with its key line marked: what the product does.
export function Brand() {
  return (
    <div className={styles.brand}>
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0e5a45" />
        <path d="M9 10h14M9 22h9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="7.5" y="13" width="17" height="6" rx="1.6" fill="#ffe484" />
      </svg>
      EnterpriseRag
    </div>
  );
}
