import ui from "@/components/ui/ui.module.css";

import type { Notice } from "./use-load";

export function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const bad = notice.kind === "error";
  return (
    <p role={bad ? "alert" : "status"} className={bad ? ui.alert : ui.success}>
      {notice.text}
    </p>
  );
}

// Loading and failed states of a list; nothing once it has data and the last load worked.
export function LoadState({
  loaded,
  failed,
  what,
  onRetry,
}: {
  loaded: boolean;
  failed: boolean;
  what: string;
  onRetry: () => void;
}) {
  if (failed)
    return (
      <p role="alert" className={ui.alert}>
        {loaded ? `Could not refresh ${what}.` : `Could not load ${what}.`}{" "}
        <button type="button" className={ui.textButton} onClick={onRetry}>
          Try again
        </button>
      </p>
    );
  if (loaded) return null;
  return (
    <p role="status" className={ui.muted}>
      Loading {what}…
    </p>
  );
}
