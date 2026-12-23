import { Icon, type IconName } from "@/components/ui/icons";

import styles from "./upload.module.css";

export type CheckResult = {
  name: "malware" | "parsing" | "prompt_injection" | "pii";
  result: "pending" | "passed" | "issue_found" | "not_run" | "failed";
  detail: string | null;
};

const LABEL: Record<CheckResult["name"], string> = {
  malware: "Malware scan",
  parsing: "Parsing",
  prompt_injection: "Prompt injection",
  pii: "PII",
};

const RESULT: Record<CheckResult["result"], { text: string; icon: IconName; tone: string }> = {
  passed: { text: "passed", icon: "check", tone: styles.good },
  issue_found: { text: "issue found", icon: "alert", tone: styles.warn },
  failed: { text: "failed", icon: "close", tone: styles.bad },
  not_run: { text: "not run", icon: "minus", tone: styles.dim },
  pending: { text: "pending", icon: "clock", tone: styles.dim },
};

// BR-WEBUPLOAD-02: shows exactly what the backend reports (FR-ING-17), no inference.
export function CheckList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className={styles.checks}>
      {checks.map((c) => {
        const r = RESULT[c.result] ?? RESULT.pending;
        return (
          <li key={c.name} className={styles.check}>
            <span className={`${styles.icon} ${r.tone}`}>
              <Icon name={r.icon} size={15} />
            </span>
            <span className={styles.label}>{LABEL[c.name] ?? c.name}</span>
            <span className={r.tone}>{r.text}</span>
            {c.detail && <span className={styles.detail}>{c.detail}</span>}
          </li>
        );
      })}
    </ul>
  );
}
