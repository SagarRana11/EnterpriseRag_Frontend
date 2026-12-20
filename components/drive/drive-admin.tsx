"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import auth from "@/components/auth/auth.module.css";
import home from "@/components/auth/home.module.css";
import { AccessTagsPicker } from "@/components/access/access-tags-picker";
import { DocumentAccess } from "@/components/access/document-access";
import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { isSuperAdmin } from "@/lib/access/ability";
import { type AccessTags, type Classification, EMPTY_TAGS, tagsReady } from "@/lib/access/tags";
import { folderId } from "@/lib/drive/folder-id";

import { DrivePicker } from "./drive-picker";
import { FileViewer, type ViewerFile } from "./file-viewer";

import styles from "./drive.module.css";

interface Connection {
  account_email: string;
  status: "active" | "revoked";
}
interface Folder {
  id: string;
  folder_id: string;
  name: string;
  last_synced_at: string | null;
}
interface DocumentRow {
  id: string;
  title: string;
  source: string;
  active_version_id: string | null;
  latest_version: { id: string; status: string; mime_type: string; size_bytes: number } | null;
  updated_at: string;
  // Backend DocumentOut (spec 013 FR-ACC-07).
  department_ids?: string[];
  classification?: Classification;
}
type Notice = { kind: "ok" | "error"; text: string } | null;

const POLL_MS = 5000;

const STATUS_TONE: Record<string, string> = {
  ready: "ok",
  failed: "bad",
  quarantined: "bad",
};

function fileIcon(mime = ""): string {
  if (mime === "application/pdf") return "📕";
  if (mime.includes("spreadsheet") || mime === "text/csv") return "📊";
  if (mime.includes("presentation")) return "📽️";
  if (mime.includes("word")) return "📘";
  if (mime === "text/html") return "🌐";
  return "📄";
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

async function detail(resp: Response, fallback: string): Promise<string> {
  try {
    const body = (await resp.json()) as { detail?: unknown };
    return typeof body.detail === "string" ? body.detail : fallback;
  } catch {
    return fallback;
  }
}

// Only Google's OAuth host is a valid sign-in target (no open redirect via the backend).
function googleUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "accounts.google.com" ? url.href : null;
  } catch {
    return null;
  }
}

// FR-WEBDRIVE-02..07: Admin page for the Drive connector.
export function DriveAdmin() {
  const { authFetch } = useSession();
  const access = useAccess();
  const params = useSearchParams();
  const [connection, setConnection] = useState<Connection | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<ViewerFile | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [tags, setTags] = useState<AccessTags>(EMPTY_TAGS);
  const [notice, setNotice] = useState<Notice>(() => {
    const flag = params.get("gdrive");
    if (flag === "connected") return { kind: "ok", text: "Google Drive connected." };
    if (flag === "error")
      return { kind: "error", text: "Google Drive connection failed. Try again." };
    return null;
  });
  // Drive connector routes are Super Admin only.
  const isAdmin = isSuperAdmin(access.me);

  const loadConnection = useCallback(async () => {
    const resp = await authFetch("/api/connectors/gdrive");
    if (resp.status === 503) {
      setConfigured(false);
      return;
    }
    setConfigured(true);
    setLoadFailed(!resp.ok && resp.status !== 404);
    if (resp.status === 404) {
      setConnection(null);
      setFolders([]);
      return;
    }
    if (!resp.ok) {
      setNotice({
        kind: "error",
        text: await detail(resp, "Could not load the Drive connection."),
      });
      return;
    }
    setConnection((await resp.json()) as Connection);
    const f = await authFetch("/api/connectors/gdrive/folders");
    if (f.ok) setFolders((await f.json()) as Folder[]);
  }, [authFetch]);

  const polling = useRef(false);
  const loadDocuments = useCallback(async () => {
    if (polling.current || document.hidden) return;
    polling.current = true;
    try {
      const resp = await authFetch("/api/documents");
      if (resp.ok) setDocuments((await resp.json()) as DocumentRow[]);
    } finally {
      polling.current = false;
    }
  }, [authFetch]);

  useEffect(() => {
    if (!isAdmin) return;
    // First load is deferred like the polls: state changes only in async callbacks.
    const first = setTimeout(() => {
      void loadConnection();
      void loadDocuments();
    }, 0);
    const timer = setInterval(() => void loadDocuments(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isAdmin, loadConnection, loadDocuments]);

  if (access.status === "loading") return <p role="status">Loading…</p>;
  if (access.status === "error")
    return <p role="alert">Could not load your permissions. Reload the page to try again.</p>;
  if (!isAdmin) {
    return (
      <section className={home.panel}>
        <p>Admins only.</p>
      </section>
    );
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  const connect = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive/auth-url");
      if (!resp.ok) {
        setNotice({ kind: "error", text: await detail(resp, "Could not start Google sign-in.") });
        return;
      }
      const url = googleUrl(((await resp.json()) as { url?: unknown }).url);
      if (!url) {
        setNotice({ kind: "error", text: "Unexpected sign-in address from the server." });
        return;
      }
      window.location.assign(url);
    });

  const disconnect = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive", { method: "DELETE" });
      setNotice(
        resp.ok
          ? { kind: "ok", text: "Disconnected. Synced documents are kept." }
          : { kind: "error", text: await detail(resp, "Disconnect failed.") },
      );
      await loadConnection();
    });

  const addFolder = (event: FormEvent) => {
    event.preventDefault();
    const id = folderId(input);
    if (!id) {
      const isFile = /docs\.google\.com\/|\/file\/d\//.test(input);
      setNotice({
        kind: "error",
        text: isFile
          ? "That link is a file, not a folder. Pick files in Browse Drive below instead."
          : "Enter a Drive folder ID or folder URL.",
      });
      return;
    }
    registerFolder(id);
  };

  const registerFolder = (id: string) =>
    void run(async () => {
      const resp = await authFetch("/api/connectors/gdrive/folders", {
        method: "POST",
        // FR-WEBACC-02: files synced from this folder are filed under these tags.
        body: JSON.stringify({
          folder_id: id,
          department_ids: tags.departmentIds,
          classification: tags.classification,
        }),
      });
      if (resp.ok) {
        setInput("");
        setNotice({ kind: "ok", text: "Folder added." });
      } else {
        const fallback =
          resp.status === 404 ? "Folder not found in Drive." : "Could not add the folder.";
        setNotice({ kind: "error", text: await detail(resp, fallback) });
      }
      await loadConnection();
    });

  // Fetch with the in-memory token, then preview in-app (no forced download).
  const openDocument = (d: DocumentRow) => {
    const versionId = d.active_version_id ?? d.latest_version?.id;
    if (!versionId) return;
    setOpening(d.id);
    void (async () => {
      try {
        const resp = await authFetch(`/api/documents/${d.id}/versions/${versionId}/original`);
        if (!resp.ok) {
          setNotice({ kind: "error", text: await detail(resp, "Could not open the file.") });
          return;
        }
        setViewing({
          title: d.title,
          mimeType: d.latest_version?.mime_type ?? resp.headers.get("content-type") ?? "",
          blob: await resp.blob(),
        });
      } finally {
        setOpening(null);
      }
    })();
  };

  const removeFolder = (id: string) =>
    run(async () => {
      const resp = await authFetch(`/api/connectors/gdrive/folders/${id}`, { method: "DELETE" });
      if (!resp.ok) {
        setNotice({ kind: "error", text: await detail(resp, "Could not remove the folder.") });
      }
      await loadConnection();
    });

  const sync = () =>
    run(async () => {
      const resp = await authFetch("/api/connectors/gdrive/sync", { method: "POST" });
      setNotice(
        resp.ok
          ? { kind: "ok", text: "Sync queued. Documents appear below as they are processed." }
          : { kind: "error", text: await detail(resp, "Sync failed to start.") },
      );
    });

  return (
    <div className={styles.stack}>
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={notice.kind === "error" ? auth.error : styles.ok}
        >
          {notice.text}
        </p>
      )}

      <section className={home.panel} aria-label="Connection">
        <h2 className={styles.title}>Connection</h2>
        {!configured ? (
          <p className={styles.muted}>Drive connector not configured on the server.</p>
        ) : loadFailed ? (
          <p className={styles.muted}>Connection status unavailable.</p>
        ) : connection ? (
          <div className={styles.row}>
            <div className={styles.account}>
              <span className={styles.avatar} aria-hidden>
                {connection.account_email[0]?.toUpperCase()}
              </span>
              <div>
                <strong>{connection.account_email}</strong>
                <div className={styles.muted}>
                  <span
                    className={`${styles.dot} ${connection.status === "active" ? styles.dotOk : styles.dotBad}`}
                  />{" "}
                  {connection.status === "active"
                    ? "Connected"
                    : "Access was revoked. Reconnect to resume syncing."}
                </div>
              </div>
            </div>
            <div className={styles.actions}>
              {connection.status === "revoked" && (
                <button
                  className={auth.button}
                  type="button"
                  disabled={busy}
                  onClick={() => void connect()}
                >
                  Reconnect
                </button>
              )}
              <button
                className={auth.secondary}
                type="button"
                disabled={busy}
                onClick={() => void disconnect()}
              >
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <button
            className={auth.button}
            type="button"
            disabled={busy}
            onClick={() => void connect()}
          >
            Connect Google Drive
          </button>
        )}
      </section>

      {connection && (
        <section className={home.panel} aria-label="Folders">
          <div className={styles.row}>
            <h2 className={styles.title}>Folders</h2>
            <button
              className={auth.button}
              type="button"
              disabled={busy || !folders.length}
              onClick={() => void sync()}
            >
              Sync now
            </button>
          </div>
          <AccessTagsPicker authFetch={authFetch} value={tags} onChange={setTags} />
          <form className={styles.add} onSubmit={addFolder}>
            <label className={auth.field}>
              Folder ID or URL
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/…"
              />
            </label>
            <button className={auth.secondary} type="submit" disabled={busy || !tagsReady(tags)}>
              Add folder
            </button>
          </form>
          {folders.length === 0 ? (
            <p className={styles.muted}>No folders yet.</p>
          ) : (
            <ul className={styles.list}>
              {folders.map((f) => (
                <li key={f.id} className={styles.item}>
                  <span>
                    <strong>{f.name}</strong> <code className={styles.muted}>{f.folder_id}</code>{" "}
                    <span className={styles.muted}>
                      {f.last_synced_at
                        ? `synced ${new Date(f.last_synced_at).toLocaleString()}`
                        : "never synced"}
                    </span>
                  </span>
                  <button
                    className={auth.secondary}
                    type="button"
                    disabled={busy}
                    onClick={() => void removeFolder(f.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={home.panel} aria-label="Documents">
        <div className={styles.row}>
          <h2 className={styles.title}>
            Documents <span className={styles.count}>{documents.length}</span>
          </h2>
        </div>
        {documents.length === 0 ? (
          <p className={styles.empty}>No documents yet. Import files from Drive below.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Access</th>
                  <th>Updated</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {documents.map((d) => {
                  const status = d.latest_version?.status ?? "—";
                  const ready = status === "ready";
                  return (
                    <tr key={d.id}>
                      <td>
                        <span className={styles.docName}>
                          <span aria-hidden>{fileIcon(d.latest_version?.mime_type)}</span>
                          {ready ? (
                            <button
                              type="button"
                              className={styles.nameLink}
                              onClick={() => openDocument(d)}
                            >
                              {d.title}
                            </button>
                          ) : (
                            d.title
                          )}
                        </span>
                      </td>
                      <td>
                        <span className={styles.source}>{d.source}</span>
                      </td>
                      <td>
                        <span
                          className={`${styles.status} ${styles[STATUS_TONE[status] ?? "busy"]}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td>
                        {d.department_ids && d.classification && (
                          <DocumentAccess
                            authFetch={authFetch}
                            documentId={d.id}
                            title={d.title}
                            departmentIds={d.department_ids}
                            classification={d.classification}
                            onSaved={() => void loadDocuments()}
                          />
                        )}
                      </td>
                      <td className={styles.muted}>{d.updated_at ? ago(d.updated_at) : ""}</td>
                      <td className={styles.right}>
                        {ready && (
                          <button
                            type="button"
                            className={styles.openBtn}
                            aria-label={`Open ${d.title}`}
                            disabled={opening === d.id}
                            onClick={() => openDocument(d)}
                          >
                            {opening === d.id ? "Opening…" : "Open"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {connection?.status === "active" && (
        <DrivePicker
          authFetch={authFetch}
          notify={(kind, text) => setNotice({ kind, text })}
          onAddFolder={registerFolder}
          tags={tags}
        />
      )}

      {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
