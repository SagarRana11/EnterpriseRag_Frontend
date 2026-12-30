"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { CheckResult } from "@/components/upload/check-list";
import type { AccessTags, Classification } from "@/lib/access/tags";
import type { VersionRisk } from "@/lib/documents";
import { precheck } from "@/lib/upload/precheck";
import { type Progress, type Stage, stageOf } from "@/lib/upload/stage";

export type AuthFetch = (input: string, init?: RequestInit) => Promise<Response>;

// The parts of backend `GET /documents` this page uses.
export type StoredDocument = Omit<Progress, "latest_version"> & {
  id: string;
  title: string;
  source: string;
  updated_at?: string;
  department_ids?: string[];
  classification?: Classification;
  category_id?: string | null;
  latest_version:
    | (Omit<VersionRisk, "status"> &
        NonNullable<Progress["latest_version"]> & {
          id: string;
          filename?: string;
          size_bytes?: number;
          mime_type?: string;
          checks?: CheckResult[];
        })
    | null;
};

export type Row = {
  doc: StoredDocument;
  stage: Stage;
  // The same object until the next load, so RiskActions can tell an outdated state.
  risk: VersionRisk;
  // Took longer than the page waits for.
  late: boolean;
};

export type Upload = {
  key: number;
  name: string;
  state: "uploading" | "stored" | "error";
  error?: string;
  departmentIds: string[];
  documentId?: string;
  at: number;
};

// Backend GdriveImportOut (FR-ING-19).
export interface DriveImport {
  file_id: string;
  name: string | null;
  state: "queued" | "downloading" | "imported" | "unchanged" | "skipped" | "failed";
  reason: string | null;
  document_id: string | null;
  updated_at: string;
}

export type Timing = {
  // While a file is checked and parsed (FR-WEBUPLOAD-05).
  pollMs?: number;
  timeoutMs?: number;
  // FR-WEBUPLOAD-10: indexing can wait behind other files for a long time, so ask less often.
  indexPollMs?: number;
  // Synced folders add documents on their own (FR-WEBDRIVE-05).
  drivePollMs?: number;
};
const INDEX_TIMEOUT_MS = 2 * 60 * 60 * 1000;
const RETRY_MS = 5000;

async function errorText(resp: Response): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // fall through
  }
  return `Upload failed (${resp.status})`;
}

// Every document the caller can open, how far each one got, and the files on their way in.
export function useDocuments(
  authFetch: AuthFetch,
  // `drive`: also the files picked from Google Drive. Super Admins only (FR-WEBDOCS-08).
  { enabled, drive }: { enabled: boolean; drive: boolean },
  {
    pollMs = 3000,
    timeoutMs = 10 * 60 * 1000,
    indexPollMs = 10_000,
    drivePollMs = 5000,
  }: Timing = {},
) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [imports, setImports] = useState<DriveImport[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [failed, setFailed] = useState(false);
  // Counts finished loads: each one plans the next.
  const [beat, setBeat] = useState(0);
  // Newest load wins: a slower, older reply never replaces it.
  const newest = useRef(0);
  const nextKey = useRef(0);
  // When each document entered the phase it is in.
  const since = useRef(new Map<string, { phase: Stage["phase"]; at: number }>());

  // False when the list could not be loaded.
  const load = useCallback(async (): Promise<boolean> => {
    const mine = ++newest.current;
    let ok = false;
    try {
      // Imports first: a document they name is then in the list that follows.
      const noted = drive ? await authFetch("/api/connectors/gdrive/imports") : null;
      const nextImports = noted?.ok ? ((await noted.json()) as DriveImport[]) : null;
      const resp = await authFetch("/api/documents");
      const docs = resp.ok ? ((await resp.json()) as StoredDocument[]) : null;
      if (docs && mine === newest.current) {
        ok = true;
        const now = Date.now();
        const next = docs.map((doc): Row => {
          const stage = stageOf(doc);
          const before = since.current.get(doc.id);
          const at = before?.phase === stage.phase ? before.at : now;
          since.current.set(doc.id, { phase: stage.phase, at });
          const limit = stage.phase === "index" ? INDEX_TIMEOUT_MS : timeoutMs;
          return {
            doc,
            stage,
            risk: { ...doc.latest_version },
            late: stage.phase !== "settled" && now - at >= limit,
          };
        });
        setRows(next);
        if (nextImports) setImports(nextImports);
        const known = new Set(docs.map((d) => d.id));
        setUploads((all) => all.filter((u) => !u.documentId || !known.has(u.documentId)));
      }
    } catch {
      // Network blip: the next load tries again.
    }
    if (mine === newest.current) {
      setFailed(!ok);
      setBeat((n) => n + 1);
    }
    return ok;
  }, [authFetch, drive, timeoutMs]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled || beat === 0) return;
    const waits: number[] = [];
    const active = (rows ?? []).filter((r) => !r.late);
    if (!rows) waits.push(RETRY_MS);
    if (drive) waits.push(drivePollMs);
    if (
      active.some((r) => r.stage.phase === "checks") ||
      uploads.some((u) => u.state === "stored" && Date.now() - u.at < timeoutMs)
    )
      waits.push(pollMs);
    if (active.some((r) => r.stage.phase === "index")) waits.push(indexPollMs);
    if (!waits.length) return;
    const timer = setTimeout(
      () => (document.hidden ? setBeat((n) => n + 1) : void load()),
      Math.min(...waits),
    );
    return () => clearTimeout(timer);
  }, [beat, drive, drivePollMs, enabled, indexPollMs, load, pollMs, rows, timeoutMs, uploads]);

  const send = async (key: number, file: File, tags: AccessTags) => {
    const update = (patch: Partial<Upload>) =>
      setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...patch } : u)));
    const form = new FormData();
    form.append("file", file);
    // FR-WEBACC-01: backend FR-ACC-08 requires 1..20 departments.
    for (const id of tags.departmentIds) form.append("departments", id);
    form.append("classification", tags.classification);
    if (tags.categoryId) form.append("category", tags.categoryId);
    try {
      const resp = await authFetch("/api/documents", { method: "POST", body: form });
      if (!resp.ok) {
        update({ state: "error", error: await errorText(resp) });
        return;
      }
      const { document_id } = (await resp.json()) as { document_id: string };
      update({ state: "stored", documentId: document_id, at: Date.now() });
    } catch {
      update({ state: "error", error: "Upload failed (network)" });
      return;
    }
    void load();
  };

  const upload = (files: File[], tags: AccessTags) => {
    const added = files.map((file) => ({ file, key: nextKey.current++, problem: precheck(file) }));
    setUploads((all) => [
      ...added.map(({ file, key, problem }): Upload => ({
        key,
        name: file.name,
        state: problem ? "error" : "uploading",
        error: problem ?? undefined,
        departmentIds: tags.departmentIds,
        at: Date.now(),
      })),
      ...all,
    ]);
    for (const { file, key, problem } of added) if (!problem) void send(key, file, tags);
  };

  // A deleted document leaves at once, and no reply already under way brings it back.
  const forget = (id: string) => {
    setRows((all) => all && all.filter((r) => r.doc.id !== id));
    void load();
  };

  return { rows, imports, uploads, failed, load, upload, forget };
}
