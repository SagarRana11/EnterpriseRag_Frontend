"use client";

import { useCallback, useEffect, useState } from "react";

import type { Category } from "@/lib/privacy/types";

import type { AuthFetch } from "./use-documents";

export type Categories = {
  // `off`: no category is asked. Also with a backend that has no review step (FR-WEBPII-06).
  status: "loading" | "off" | "on" | "error";
  all: Category[];
};

// Whether new documents need a category, and which ones there are (D-0226).
export function useCategories(authFetch: AuthFetch, enabled: boolean) {
  const [state, setState] = useState<Categories>({ status: "loading", all: [] });

  const load = useCallback(async () => {
    try {
      const resp = await authFetch("/api/privacy/settings");
      if (resp.status === 404) return setState({ status: "off", all: [] });
      if (!resp.ok) return setState({ status: "error", all: [] });
      const settings = (await resp.json()) as { review_enabled?: boolean };
      if (settings.review_enabled !== true) return setState({ status: "off", all: [] });
      const listed = await authFetch("/api/privacy/categories");
      setState(
        listed.ok
          ? { status: "on", all: (await listed.json()) as Category[] }
          : { status: "error", all: [] },
      );
    } catch {
      setState({ status: "error", all: [] });
    }
  }, [authFetch]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [enabled, load]);

  return { ...state, load };
}

// FR-WEBPII-07: null is the category General.
export function categoryName(all: Category[], id: string | null | undefined): string {
  if (!id) return "General";
  return all.find((c) => c.id === id)?.name ?? "a category that is gone";
}
