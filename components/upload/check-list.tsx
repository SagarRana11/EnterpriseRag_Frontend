import { Icon, type IconName } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";

import styles from "./upload.module.css";

export type CheckResult = {
  name: "malware" | "parsing" | "prompt_injection" | "pii" | "picture_description";
  result: "pending" | "running" | "passed" | "issue_found" | "incomplete" | "not_run" | "failed";
  detail: string | null;
};

const LABEL: Record<CheckResult["name"], string> = {
  malware: "Malware scan",
  parsing: "Parsing",
  prompt_injection: "Prompt injection",
  pii: "PII",
  picture_description: "Picture descriptions",
};

// Without an icon the check runs now and shows the spinner.
const RESULT: Record<CheckResult["result"], { text: string; icon: IconName | null; tone: string }> =
  {
    running: { text: "running", icon: null, tone: styles.running },
    passed: { text: "passed", icon: "check", tone: styles.good },
    issue_found: { text: "issue found", icon: "alert", tone: styles.warn },
    incomplete: { text: "not fully checked", icon: "alert", tone: styles.warn },
    failed: { text: "failed", icon: "close", tone: styles.bad },
    not_run: { text: "not run", icon: "minus", tone: styles.dim },
    pending: { text: "pending", icon: "clock", tone: styles.dim },
  };

// One line for all checks, on the card and in the pipeline.
export function checkTone(checks: CheckResult[]): {
  tone: "ok" | "warn" | "bad" | "dim";
  text: string;
} {
  const n = (r: CheckResult["result"]) => checks.filter((c) => c.result === r).length;
  if (n("failed")) return { tone: "bad", text: `${n("failed")} failed` };
  if (n("running")) {
    const done = checks.length - n("pending") - n("running");
    return { tone: "dim", text: `${done} of ${checks.length} done` };
  }
  if (n("pending")) {
    const done = checks.length - n("pending");
    return { tone: "dim", text: `${done} of ${checks.length} done · ${n("pending")} pending` };
  }
  const parts = [`${n("passed")} passed`];
  if (n("issue_found")) parts.push(`${n("issue_found")} issue${n("issue_found") > 1 ? "s" : ""}`);
  if (n("incomplete")) parts.push(`${n("incomplete")} not fully checked`);
  return { tone: n("issue_found") || n("incomplete") ? "warn" : "ok", text: parts.join(" · ") };
}

// BR-WEBUPLOAD-02: shows exactly what the backend reports (FR-ING-17), no inference.
export function CheckList({ checks }: { checks: CheckResult[] }) {
  return (
    <ul className={styles.checks}>
      {checks.map((c) => {
        // FR-WEBRRV-06: a state this version does not know is shown as the backend sent it.
        const r = RESULT[c.result] ?? {
          ...RESULT.not_run,
          text: String(c.result).replaceAll("_", " "),
        };
        return (
          <li key={c.name} className={styles.check}>
            <span className={`${styles.icon} ${r.tone}`}>
              {r.icon ? (
                <Icon name={r.icon} size={15} />
              ) : (
                <span className={ui.spinner} aria-hidden="true" />
              )}
            </span>
            <span className={styles.label}>{LABEL[c.name] ?? c.name}</span>
            <span className={r.tone}>{r.text}</span>
            {c.detail && c.detail.toLowerCase() !== r.text && (
              <span className={styles.detail}>{c.detail}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
