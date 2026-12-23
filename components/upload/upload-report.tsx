"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { AccessPending } from "@/components/access/access-pending";
import { AccessTagsPicker } from "@/components/access/access-tags-picker";
import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { canManageDocument, canUploadAnywhere } from "@/lib/access/ability";
import { type AccessTags, EMPTY_TAGS, tagsReady } from "@/lib/access/tags";
import { precheck } from "@/lib/upload/precheck";

import { type CheckResult, CheckList } from "./check-list";
import type { ParsedDocument } from "./parsed-view";
import { PipelineWorkspace } from "./pipeline-workspace";
import styles from "./upload.module.css";

type Card = {
  key: number;
  name: string;
  size: number;
  state: "uploading" | "processing" | "done" | "timeout" | "error";
  error?: string;
  checks?: CheckResult[];
  documentId?: string;
  versionId?: string;
  parsed?: ParsedDocument;
  parsedState?: "loading" | "error";
  departmentIds?: string[];
};

type StoredDocument = {
  id: string;
  created_at: string;
  department_ids: string[];
  latest_version: {
    id: string;
    filename: string;
    size_bytes: number;
    checks: CheckResult[];
  } | null;
};

const POLL_MS = 3000; // FR-WEBUPLOAD-05
const TIMEOUT_MS = 10 * 60 * 1000;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function errorText(resp: Response): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // fall through
  }
  return `Upload failed (${resp.status})`;
}

// A finished report can still hold a failed or flagged check, so "Done" alone is not green.
function tone(card: Card): string {
  if (card.state === "uploading" || card.state === "processing") return "busy";
  if (card.state === "error") return "bad";
  if (card.state === "timeout") return "warn";
  if (card.checks?.some((c) => c.result === "failed")) return "bad";
  return card.checks?.some((c) => c.result === "issue_found") ? "warn" : "ok";
}

const STATE_TEXT: Record<Card["state"], string> = {
  uploading: "Uploading…",
  processing: "Processing…",
  done: "Done",
  timeout: "Still processing; check later",
  error: "Not uploaded",
};

export function UploadReport({
  pollMs = POLL_MS,
  timeoutMs = TIMEOUT_MS,
}: {
  pollMs?: number;
  timeoutMs?: number;
}) {
  const { authFetch } = useSession();
  const access = useAccess();
  // FR-WEBACC-03: anyone who may tag documents in some department can upload.
  const canUpload = canUploadAnywhere(access.me, access.ability);
  const [cards, setCards] = useState<Card[]>([]);
  const [tags, setTags] = useState<AccessTags>(EMPTY_TAGS);
  const ready = tagsReady(tags);
  const [over, setOver] = useState(false);
  const [removing, setRemoving] = useState<Card | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const nextKey = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const update = useCallback((key: number, patch: Partial<Card>) => {
    if (!alive.current) return;
    setCards((all) => all.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }, []);

  const sleep = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timers.current.delete(timer);
          resolve();
        }, ms);
        timers.current.add(timer);
      }),
    [],
  );

  // FR-WEBUPLOAD-05: poll until no check is pending, or give up after the timeout.
  const track = useCallback(
    async (key: number, documentId: string) => {
      const started = Date.now();
      while (alive.current) {
        await sleep(pollMs);
        if (!alive.current) return;
        try {
          const resp = await authFetch(`/api/documents/${documentId}`);
          if (!alive.current) return;
          if (resp.ok) {
            const body = (await resp.json()) as {
              latest_version?: { id?: string; checks?: CheckResult[] };
            };
            const checks = body.latest_version?.checks ?? [];
            const pending = checks.some((c) => c.result === "pending");
            update(key, {
              checks,
              documentId,
              versionId: body.latest_version?.id,
              state: pending ? "processing" : "done",
            });
            if (!pending) return;
          } else if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
            // Gone or no longer allowed: retrying for 10 min would not help.
            update(key, { state: "error", error: `Could not load report (${resp.status})` });
            return;
          }
        } catch {
          // Network blip: keep polling until the timeout.
        }
        if (Date.now() - started >= timeoutMs) {
          update(key, { state: "timeout" });
          return;
        }
      }
    },
    [authFetch, pollMs, sleep, timeoutMs, update],
  );

  const upload = useCallback(
    async (key: number, file: File, tags: AccessTags) => {
      const form = new FormData();
      form.append("file", file);
      // FR-WEBACC-01: backend FR-ACC-08 requires 1..20 departments.
      for (const id of tags.departmentIds) form.append("departments", id);
      form.append("classification", tags.classification);
      let documentId: string;
      try {
        const resp = await authFetch("/api/documents", { method: "POST", body: form });
        if (!resp.ok) {
          update(key, { state: "error", error: await errorText(resp) });
          return;
        }
        documentId = ((await resp.json()) as { document_id: string }).document_id;
      } catch {
        update(key, { state: "error", error: "Upload failed (network)" });
        return;
      }
      update(key, { state: "processing", documentId });
      void track(key, documentId);
    },
    [authFetch, track, update],
  );

  const showParsed = async (card: Card) => {
    if (card.parsed) {
      update(card.key, { parsed: undefined });
      return;
    }
    update(card.key, { parsedState: "loading" });
    try {
      const resp = await authFetch(
        `/api/documents/${card.documentId}/versions/${card.versionId}/parsed`,
      );
      if (!resp.ok) throw new Error(String(resp.status));
      update(card.key, { parsed: (await resp.json()) as ParsedDocument, parsedState: undefined });
    } catch {
      update(card.key, { parsedState: "error" });
    }
  };

  const askRemove = (card: Card) => {
    setRemoved(null);
    setRemoveError(null);
    setRemoving(card);
  };

  // FR-WEBUPLOAD-09: the backend decides; 404 means someone already deleted it.
  const remove = async (card: Card) => {
    setDeleting(true);
    setRemoveError(null);
    try {
      const resp = await authFetch(`/api/documents/${card.documentId}`, { method: "DELETE" });
      if (!resp.ok && resp.status !== 404) {
        setRemoveError(
          resp.status === 403
            ? "You are not allowed to delete this document."
            : `Could not delete the document (${resp.status}). Try again.`,
        );
        return;
      }
      setCards((all) => all.filter((c) => c.key !== card.key));
      setRemoving(null);
      setRemoved(card.name);
    } catch {
      setRemoveError("Could not reach the server. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  // FR-WEBUPLOAD-08 (D-0068): earlier uploads come back when the page opens again.
  useEffect(() => {
    if (!canUpload) return;
    void (async () => {
      try {
        const resp = await authFetch("/api/documents");
        if (!resp.ok || !alive.current) return;
        const docs = (await resp.json()) as StoredDocument[];
        const loaded: Card[] = docs
          .filter((d) => d.latest_version)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((d) => {
            const v = d.latest_version!;
            const pending = v.checks.some((c) => c.result === "pending");
            return {
              key: nextKey.current++,
              name: v.filename,
              size: v.size_bytes,
              state: pending ? "processing" : "done",
              checks: v.checks,
              documentId: d.id,
              versionId: v.id,
              departmentIds: d.department_ids,
            };
          });
        // Uploads started before the list arrived stay on top.
        setCards((now) => [...now, ...loaded]);
        loaded
          .filter((c) => c.state === "processing")
          .forEach((c) => void track(c.key, c.documentId!));
      } catch {
        // List is a convenience: new uploads still work without it.
      }
    })();
  }, [authFetch, track, canUpload]);

  // The list follows the departments ticked under "File under"; none ticked shows all.
  const shown =
    tags.departmentIds.length === 0
      ? cards
      : cards.filter(
          (c) => !c.departmentIds || c.departmentIds.some((id) => tags.departmentIds.includes(id)),
        );

  const onFiles = (files: FileList | File[] | null) => {
    for (const file of Array.from(files ?? [])) {
      const key = nextKey.current++;
      // A dropped file must not vanish silently while no department is chosen.
      const problem = ready ? precheck(file) : "Choose at least one department first.";
      const card: Card = {
        key,
        name: file.name,
        size: file.size,
        state: "uploading",
        departmentIds: tags.departmentIds,
      };
      if (problem) {
        setCards((all) => [{ ...card, state: "error", error: problem }, ...all]);
        continue;
      }
      setCards((all) => [card, ...all]);
      void upload(key, file, tags);
    }
  };

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!canUpload) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>You cannot file documents in any department.</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <AccessTagsPicker authFetch={authFetch} value={tags} onChange={setTags} />
      <section
        className={styles.drop}
        data-over={over}
        aria-label="Upload"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles(e.dataTransfer.files);
        }}
      >
        <div>
          <strong>{over ? "Drop to upload" : "Drop files here"}</strong>
          <p className={ui.muted}>
            {ready
              ? "PDF, DOCX, PPTX, XLSX, CSV, HTML, MD or TXT, up to 50 MB each."
              : "First choose where the files belong."}
          </p>
        </div>
        <label className={ui.button} aria-disabled={!ready}>
          <Icon name="upload" size={16} />
          Choose files
          <input
            className={ui.srOnly}
            type="file"
            multiple
            disabled={!ready}
            aria-label="Choose files"
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </section>
      {removed && (
        <p className={ui.success} role="status">
          {removed} deleted.
        </p>
      )}
      {shown.length > 0 && (
        <div className={styles.cards}>
          {shown.map((c) => (
            <section key={c.key} className={styles.card} aria-label={c.name}>
              <div className={styles.cardHead}>
                <FileGlyph type={c.name} />
                <div className={styles.cardTitle}>
                  <span className={styles.name}>{c.name}</span>
                  <span className={ui.muted}>{formatSize(c.size)}</span>
                </div>
                {c.versionId &&
                  c.checks?.some((k) => k.name === "parsing" && k.result === "passed") && (
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      disabled={c.parsedState === "loading"}
                      onClick={() => void showParsed(c)}
                    >
                      {c.parsed ? "Hide parsed output" : "View parsed output"}
                    </button>
                  )}
                {c.documentId &&
                  canManageDocument(access.me, access.ability, c.departmentIds ?? []) && (
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      aria-label={`Delete ${c.name}`}
                      onClick={() => askRemove(c)}
                    >
                      Delete
                    </button>
                  )}
                <span className={ui.status} data-tone={tone(c)} aria-live="polite">
                  {STATE_TEXT[c.state]}
                </span>
              </div>
              {c.error && (
                <p className={ui.alert} role="alert">
                  {c.error}
                </p>
              )}
              {c.checks && !c.parsed && <CheckList checks={c.checks} />}
              {c.parsedState === "error" && (
                <p className={ui.alert} role="alert">
                  Parsed output unavailable.
                </p>
              )}
              {c.parsed && c.documentId && c.versionId && (
                <PipelineWorkspace
                  name={c.name}
                  size={formatSize(c.size)}
                  documentId={c.documentId}
                  versionId={c.versionId}
                  checks={c.checks ?? []}
                  parsed={c.parsed}
                />
              )}
            </section>
          ))}
        </div>
      )}
      {removing && (
        <Dialog title="Delete document?" onClose={() => !deleting && setRemoving(null)}>
          <p>
            <strong>{removing.name}</strong> stops appearing in search and answers for everyone. It
            cannot be brought back from here.
          </p>
          {removeError && (
            <p className={ui.alert} role="alert">
              {removeError}
            </p>
          )}
          <DialogActions>
            <button
              type="button"
              className={ui.ghost}
              disabled={deleting}
              onClick={() => setRemoving(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={ui.danger}
              disabled={deleting}
              onClick={() => void remove(removing)}
            >
              {deleting ? "Deleting…" : "Delete document"}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </div>
  );
}
