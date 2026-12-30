"use client";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { ago } from "@/lib/documents";

import styles from "./documents-page.module.css";
import type { DriveFolder, DriveState } from "./use-drive";

// FR-WEBDOCS-08: the connected Google account, and the folders kept in sync with it.
export function SyncedFolders({
  drive,
  folders,
  anyFolder,
  department,
  names,
  category,
  busy,
  onConnect,
  onDisconnect,
  onRemove,
  onSync,
}: {
  drive: DriveState;
  // Those of the open department.
  folders: DriveFolder[];
  anyFolder: boolean;
  department?: string;
  names: (ids: string[] | undefined) => string | undefined;
  // Null while no category is asked.
  category: ((id: string | null | undefined) => string) | null;
  busy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onRemove: (id: string) => void;
  onSync: () => void;
}) {
  const connected = drive.status === "active" || drive.status === "revoked";
  return (
    <div className={styles.synced}>
      <section className={`${ui.panel} ${styles.account}`} aria-label="Connection">
        {drive.status === "loading" ? (
          <p className={ui.muted}>Loading…</p>
        ) : drive.status === "not_configured" ? (
          <p className={ui.muted}>Drive connector not configured on the server.</p>
        ) : drive.status === "unavailable" ? (
          <p className={ui.muted}>Connection status unavailable.</p>
        ) : connected ? (
          <>
            <div className={styles.who}>
              <strong>{drive.account}</strong>
              <span className={ui.muted}>
                {drive.status === "active"
                  ? "Connected Google account. All departments use it."
                  : "Access was revoked. Reconnect to resume syncing."}
              </span>
            </div>
            {drive.status === "revoked" && (
              <button className={ui.button} type="button" disabled={busy} onClick={onConnect}>
                Reconnect
              </button>
            )}
            <button className={ui.ghost} type="button" disabled={busy} onClick={onDisconnect}>
              Disconnect
            </button>
          </>
        ) : (
          <>
            <div className={styles.who}>
              <strong>No account connected</strong>
              <span className={ui.muted}>
                Connect one to import files and keep folders in sync.
              </span>
            </div>
            <button className={ui.button} type="button" disabled={busy} onClick={onConnect}>
              Connect Google Drive
            </button>
          </>
        )}
      </section>
      {connected && (
        <section aria-label="Folders">
          <div className={styles.explain}>
            <p>
              Files in these Drive folders are added here, and updated when they change in Drive.
              Documents already added stay if you remove a folder or delete the file in Drive.
            </p>
            <button
              className={ui.secondary}
              type="button"
              title="Checks the folders of all departments"
              disabled={busy || !anyFolder}
              onClick={onSync}
            >
              <Icon name="sync" size={16} />
              Sync now
            </button>
          </div>
          {folders.length === 0 ? (
            <p className={ui.empty}>
              <strong>
                {department ? `No folder is synced to ${department}` : "No folder is synced yet"}
              </strong>
              Add one from Drive to stop importing its files by hand.
            </p>
          ) : (
            <ul className={styles.folders}>
              {folders.map((f) => (
                <li key={f.id}>
                  <Icon name="drive" />
                  <span className={styles.folderName}>
                    <strong>{f.name}</strong>
                    {names(f.department_ids) && (
                      <span className={styles.folderTo}>
                        New files go to {names(f.department_ids)}, {f.classification}
                        {category && `. Category: ${category(f.category_id)}`}
                      </span>
                    )}
                    <code>{f.folder_id}</code>
                  </span>
                  <span className={ui.muted}>
                    {f.last_synced_at ? `Synced ${ago(f.last_synced_at)}` : "Never synced"}
                  </span>
                  <button
                    className={`${ui.ghost} ${ui.small}`}
                    type="button"
                    disabled={busy}
                    onClick={() => onRemove(f.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
