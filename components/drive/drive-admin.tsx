"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { useAccess } from "@/components/access/access-provider";
import { AccessPending } from "@/components/access/access-pending";
import { AccessTagsPicker } from "@/components/access/access-tags-picker";
import { DocumentAccess } from "@/components/access/document-access";
import { useSession } from "@/components/auth/session-provider";
import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";
import { type AccessTags, EMPTY_TAGS, tagsReady } from "@/lib/access/tags";
import { ago, type DocumentRow, documentTone } from "@/lib/documents";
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
type Notice = { kind: "ok" | "error"; text: string } | null;

const POLL_MS = 5000;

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

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!isAdmin) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Admins only.</p>
      </div>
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
    <div className={styles.page}>
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={notice.kind === "error" ? ui.alert : ui.success}
        >
          {notice.text}
        </p>
      )}

      <section className={ui.panel} aria-label="Connection">
        {!configured ? (
          <p className={ui.muted}>Drive connector not configured on the server.</p>
        ) : loadFailed ? (
          <p className={ui.muted}>Connection status unavailable.</p>
        ) : connection ? (
          <div className={styles.connection}>
            <span className={styles.avatar} aria-hidden>
              {connection.account_email[0]?.toUpperCase()}
            </span>
            <div className={styles.who}>
              <strong>{connection.account_email}</strong>
              <span className={ui.muted}>
                {connection.status === "active"
                  ? "Connected. Listed folders stay in sync."
                  : "Access was revoked. Reconnect to resume syncing."}
              </span>
            </div>
            {connection.status === "revoked" && (
              <button
                className={ui.button}
                type="button"
                disabled={busy}
                onClick={() => void connect()}
              >
                Reconnect
              </button>
            )}
            <button
              className={ui.ghost}
              type="button"
              disabled={busy}
              onClick={() => void disconnect()}
            >
              Disconnect
            </button>
          </div>
        ) : (
          <div className={styles.connection}>
            <div className={styles.who}>
              <strong>No account connected</strong>
              <span className={ui.muted}>
                Connect one to import files and keep folders in sync.
              </span>
            </div>
            <button
              className={ui.button}
              type="button"
              disabled={busy}
              onClick={() => void connect()}
            >
              Connect Google Drive
            </button>
          </div>
        )}
      </section>

      {connection && (
        <AccessTagsPicker
          authFetch={authFetch}
          value={tags}
          onChange={setTags}
          hint="Applies to folders you add and files you import below."
        />
      )}

      {connection && (
        <section aria-label="Folders">
          <div className={ui.sectionHead}>
            <h2>
              Synced folders<span className={ui.count}>{folders.length || ""}</span>
            </h2>
            <button
              className={ui.secondary}
              type="button"
              disabled={busy || !folders.length}
              onClick={() => void sync()}
            >
              <Icon name="sync" size={16} />
              Sync now
            </button>
          </div>
          {folders.length === 0 ? (
            <p className={ui.muted}>
              No folders yet. Add one by link, or open it under Browse Drive.
            </p>
          ) : (
            <ul className={styles.folders}>
              {folders.map((f) => (
                <li key={f.id}>
                  <Icon name="drive" />
                  <span className={styles.folderName}>
                    <strong>{f.name}</strong>
                    <code>{f.folder_id}</code>
                  </span>
                  <span className={ui.muted}>
                    {f.last_synced_at ? `Synced ${ago(f.last_synced_at)}` : "Never synced"}
                  </span>
                  <button
                    className={`${ui.ghost} ${ui.small}`}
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
          <form className={styles.add} onSubmit={addFolder}>
            <label className={ui.field}>
              Folder ID or URL
              <input
                className={ui.input}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/…"
              />
            </label>
            <button className={ui.secondary} type="submit" disabled={busy || !tagsReady(tags)}>
              Add folder
            </button>
          </form>
        </section>
      )}

      {connection?.status === "active" && (
        <DrivePicker
          authFetch={authFetch}
          notify={(kind, text) => setNotice({ kind, text })}
          onAddFolder={registerFolder}
          tags={tags}
        />
      )}

      <section aria-label="Documents">
        <div className={ui.sectionHead}>
          <h2>
            Documents<span className={ui.count}>{documents.length || ""}</span>
          </h2>
        </div>
        {documents.length === 0 ? (
          <p className={ui.empty}>No documents yet. Import files from Drive or upload them.</p>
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
                  const status = d.latest_version?.status;
                  const ready = status === "ready";
                  return (
                    <tr key={d.id}>
                      <td>
                        <span className={styles.docName}>
                          <FileGlyph type={d.latest_version?.mime_type ?? ""} />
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
                      <td>{d.source === "gdrive" ? "Google Drive" : "Upload"}</td>
                      <td>
                        <span
                          className={`${ui.status} ${styles.status}`}
                          data-tone={documentTone(status)}
                        >
                          {status ?? "waiting"}
                        </span>
                      </td>
                      <td className={styles.access}>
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
                      <td className={styles.time}>{d.updated_at ? ago(d.updated_at) : ""}</td>
                      <td className={styles.right}>
                        {ready && (
                          <button
                            type="button"
                            className={`${ui.ghost} ${ui.small}`}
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

      {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
