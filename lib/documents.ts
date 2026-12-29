// Backend VersionOut (spec 015 FR-INJ-12).
export interface VersionRisk {
  status?: string;
  injection_risk?: "benign" | "suspicious" | "malicious" | null;
  injection_reason?: string | null;
  quarantine_reason?: string | null;
  // Backend spec 021; undefined with an older backend (FR-WEBRRV-07).
  injection_incomplete?: boolean;
  injection_reviewed_at?: string | null;
}

// FR-WEBRISK-02: after an approval the risk stays `suspicious`, but a quarantine reason is kept.
export function awaitingReview(v: VersionRisk): boolean {
  return (
    v.injection_risk === "suspicious" &&
    v.status === "ready" &&
    !v.quarantine_reason &&
    !v.injection_reviewed_at // FR-WEBRRV-05
  );
}

export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
