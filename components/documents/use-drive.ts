"use client";

import { useCallback, useEffect, useState } from "react";

import type { AccessTags, Classification } from "@/lib/access/tags";

import type { AuthFetch } from "./use-documents";

export type DriveState =
  | { status: "loading" | "not_configured" | "unavailable" | "none" }
  | { status: "active" | "revoked"; account: string };

export interface DriveFolder {
  id: string;
  folder_id: string;
  name: string;
  last_synced_at: string | null;
  // Where files from this folder go.
  department_ids?: string[];
  classification?: Classification;
  category_id?: string | null;
}

export type Notice = { kind: "ok" | "error"; text: string } | null;

async function detail(resp: Response, fallback: string): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    return typeof body.detail === "string" ? body.detail : fallback;
  } catch {
    return fallback;
  }
}

function googleUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "accounts.google.com" ? url.href : null;
  } catch {
    return null;
  }
}

// FR-WEBDRIVE-02..07: the connected Google account and its folders. Asks nothing unless enabled:
// the connector routes are for Super Admins only.
export function useDrive(authFetch: AuthFetch, enabled: boolean, say: (notice: Notice) => void) {
  const [drive, setDrive] = useState<DriveState>({ status: "loading" });
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const resp = await authFetch("/api/connectors/gdrive");
      if (resp.status === 503) return setDrive({ status: "not_configured" });
      if (resp.status === 404) {
        setFolders([]);
        return setDrive({ status: "none" });
      }
      if (!resp.ok) {
        setDrive({ status: "unavailable" });
        return say({
          kind: "error",
          text: await detail(resp, "Could not load the Drive connection."),
        });
      }
      const found = (await resp.json()) as { account_email: string; status: "active" | "revoked" };
      setDrive({ status: found.status, account: found.account_email });
      const listed = await authFetch("/api/connectors/gdrive/folders");
      if (listed.ok) setFolders((await listed.json()) as DriveFolder[]);
    } catch {
      setDrive({ status: "unavailable" });
    }
  }, [authFetch, say]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [enabled, load]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch {
      say({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive/auth-url");
      if (!resp.ok) {
        say({ kind: "error", text: await detail(resp, "Could not start Google sign-in.") });
        return;
      }
      const url = googleUrl(((await resp.json()) as { url?: unknown }).url);
      if (url) window.location.assign(url);
      else say({ kind: "error", text: "Unexpected sign-in address from the server." });
    });

  const disconnect = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive", { method: "DELETE" });
      say(
        resp.ok
          ? { kind: "ok", text: "Disconnected. Synced documents are kept." }
          : { kind: "error", text: await detail(resp, "Disconnect failed.") },
      );
      await load();
    });

  // Says what went wrong, or null when the folder was added.
  const addFolder = async (id: string, tags: AccessTags): Promise<string | null> => {
    const resp = await authFetch("/api/connectors/gdrive/folders", {
      method: "POST",
      // FR-WEBACC-02: files synced from this folder are filed under these tags.
      body: JSON.stringify({
        folder_id: id,
        department_ids: tags.departmentIds,
        classification: tags.classification,
        ...(tags.categoryId && { category_id: tags.categoryId }),
      }),
    });
    if (!resp.ok) {
      return detail(
        resp,
        resp.status === 404 ? "Folder not found in Drive." : "Could not add the folder.",
      );
    }
    void load();
    return null;
  };

  const removeFolder = (id: string) =>
    run(async () => {
      const resp = await authFetch(`/api/connectors/gdrive/folders/${id}`, { method: "DELETE" });
      if (!resp.ok)
        say({ kind: "error", text: await detail(resp, "Could not remove the folder.") });
      await load();
    });

  const sync = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive/sync", { method: "POST" });
      say(
        resp.ok
          ? { kind: "ok", text: "Sync queued for all folders. New documents appear in the list." }
          : { kind: "error", text: await detail(resp, "Sync failed to start.") },
      );
    });

  return { drive, folders, busy, connect, disconnect, addFolder, removeFolder, sync };
}
