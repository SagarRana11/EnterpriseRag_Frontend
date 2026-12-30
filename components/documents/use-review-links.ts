"use client";

import { useEffect, useState } from "react";

import type { ReviewSummary } from "@/lib/privacy/types";

import type { AuthFetch, Row } from "./use-documents";

const RETRY_MS = 15000;
const NONE: ReadonlyMap<string, string> = new Map();

// FR-WEBPII-10: review ids by version id. The backend lists only reviews the caller may open.
export function useReviewLinks(authFetch: AuthFetch, rows: Row[] | null) {
  const [links, setLinks] = useState(NONE);
  const [tries, setTries] = useState(0);
  const waiting = (rows ?? [])
    .flatMap((r) =>
      r.doc.latest_version?.status === "awaiting_review" ? [r.doc.latest_version.id] : [],
    )
    .sort()
    .join(" ");

  useEffect(() => {
    if (!waiting) return;
    let live = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const resp = await authFetch("/api/privacy/reviews");
        if (!resp.ok) throw new Error();
        const reviews = (await resp.json()) as ReviewSummary[];
        if (live) setLinks(new Map(reviews.map((r) => [r.version_id, r.id])));
      } catch {
        // Without the list there is no link; the state still shows.
        if (live) again = setTimeout(() => setTries((n) => n + 1), RETRY_MS);
      }
    })();
    return () => {
      live = false;
      clearTimeout(again);
    };
  }, [authFetch, tries, waiting]);

  return waiting ? links : NONE;
}
