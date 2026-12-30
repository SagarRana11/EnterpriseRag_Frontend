"use client";

import { type FormEvent, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { Destination } from "@/components/access/destination";
import { DrivePicker } from "@/components/drive/drive-picker";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import type { MyDepartment } from "@/lib/access/ability";
import { departmentNames, tagsFor } from "@/lib/access/department-view";
import { type AccessTags, EMPTY_TAGS, tagsReady } from "@/lib/access/tags";
import { formatSize } from "@/lib/documents";
import { folderId } from "@/lib/drive/folder-id";
import { precheck } from "@/lib/upload/precheck";

import { CategorySelect } from "./category-select";
import styles from "./documents-page.module.css";
import type { Categories } from "./use-categories";
import type { AuthFetch } from "./use-documents";
import type { DriveState } from "./use-drive";

export type AddMode = "computer" | "files" | "folder";

const MODES = [
  { key: "computer", icon: "upload", title: "From computer", text: "Drop or choose files." },
  {
    key: "files",
    icon: "drive",
    title: "From Google Drive",
    text: "Copies files as they are now.",
  },
  {
    key: "folder",
    icon: "sync",
    title: "Sync a Drive folder",
    text: "New and changed files are added on their own.",
  },
] as const;

const NOT_READY: Partial<Record<DriveState["status"], string>> = {
  loading: "Loading…",
  not_configured: "Google Drive is not set up on the server. Ask whoever runs it.",
  unavailable: "Could not check the Google Drive connection. Reload the page to try again.",
  none: "No Google account is connected yet. All departments share one.",
  revoked: "Google Drive access was revoked. Reconnect to go on.",
};

// FR-WEBDOCS-03: the one way to add documents: where from, where to, then the files.
export function AddDocuments({
  authFetch,
  department,
  mode,
  onMode,
  files,
  onFiles,
  drive,
  driveBusy,
  categories,
  onCategories,
  onConnect,
  onUpload,
  onSyncFolder,
  onImported,
  onClose,
}: {
  authFetch: AuthFetch;
  department: MyDepartment | null;
  mode: AddMode;
  onMode: (mode: AddMode) => void;
  // Chosen or dropped, not sent yet. The page holds them because it takes the drops.
  files: File[];
  onFiles: (files: File[]) => void;
  // Null for people who may not use Google Drive (FR-WEBDOCS-08).
  drive: DriveState | null;
  driveBusy: boolean;
  categories: Categories;
  // Loads the categories again.
  onCategories: () => void;
  onConnect: () => void;
  onUpload: (files: File[], tags: AccessTags) => void;
  // Says what went wrong, or null when the folder was added.
  onSyncFolder: (folderId: string, tags: AccessTags) => Promise<string | null>;
  onImported: (files: ReadonlyMap<string, string>, tags: AccessTags) => void;
  onClose: () => void;
}) {
  const { me, ability } = useAccess();
  const own = department && tagsFor(me, ability, department);
  const [tags, setTags] = useState<AccessTags>(own ?? EMPTY_TAGS);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = tagsReady(tags) && (categories.status === "off" || !!tags.categoryId);
  const goesTo = departmentNames(me, tags.departmentIds);

  const sync = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      setError(await onSyncFolder(id, tags));
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const addLink = (event: FormEvent) => {
    event.preventDefault();
    const id = folderId(link);
    if (id) {
      void sync(id);
      return;
    }
    setError(
      /docs\.google\.com\/|\/file\/d\//.test(link)
        ? "That link is a file, not a folder. Choose “From Google Drive” to add single files."
        : "Enter a Drive folder ID or folder URL.",
    );
  };

  const good = files.filter((f) => !precheck(f));
  const count = good.length === 1 ? "1 file" : `${good.length} files`;
  const connected = drive?.status === "active";

  return (
    <Dialog
      wide
      title={own ? `Add documents to ${department.name}` : "Add documents"}
      onClose={onClose}
    >
      {drive && (
        <div className={styles.modes} role="radiogroup" aria-label="Add from">
          {MODES.map((m) => (
            <label key={m.key} className={styles.mode}>
              <input
                type="radio"
                name="add-mode"
                className={ui.srOnly}
                checked={mode === m.key}
                onChange={() => {
                  onMode(m.key);
                  setError(null);
                }}
              />
              <Icon name={m.icon} />
              <span>
                <strong>{m.title}</strong>
                <span>{m.text}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      {(mode === "computer" || connected) && (
        <>
          <Destination
            authFetch={authFetch}
            value={tags}
            onChange={(next) => setTags({ ...next, categoryId: tags.categoryId })}
            chosen={own !== null}
          />
          <CategorySelect
            categories={categories}
            value={tags.categoryId}
            onChange={(categoryId) => setTags({ ...tags, categoryId })}
            onRetry={onCategories}
          />
        </>
      )}

      {mode === "computer" ? (
        <>
          <div className={styles.drop}>
            <div>
              <strong>Drop files here</strong>
              <p className={ui.muted}>
                PDF, DOCX, PPTX, XLSX, CSV, HTML, MD or TXT, up to 50 MB each.
              </p>
            </div>
            <label className={ui.secondary}>
              <Icon name="upload" size={16} />
              Choose files
              <input
                className={ui.srOnly}
                type="file"
                multiple
                aria-label="Choose files"
                onChange={(e) => {
                  onFiles([...files, ...Array.from(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {files.length > 0 && (
            <ul className={styles.held} aria-label="Files to add">
              {files.map((f, i) => {
                const problem = precheck(f);
                return (
                  <li key={`${i}-${f.name}`}>
                    <FileGlyph type={f.name} />
                    <span>
                      {f.name}
                      <span className={problem ? styles.problem : styles.note}>
                        {problem ? `${problem}. It is not added.` : formatSize(f.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className={ui.iconButton}
                      aria-label={`Leave out ${f.name}`}
                      onClick={() => onFiles(files.filter((_, at) => at !== i))}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <DialogActions>
            <button type="button" className={ui.ghost} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.button}
              disabled={!good.length || !ready}
              onClick={() => onUpload(good, tags)}
            >
              {good.length ? `Add ${count}${goesTo && ` to ${goesTo}`}` : "Add files"}
            </button>
          </DialogActions>
        </>
      ) : !connected ? (
        <div className={styles.connect}>
          <p>{drive && NOT_READY[drive.status]}</p>
          {(drive?.status === "none" || drive?.status === "revoked") && (
            <button type="button" className={ui.button} disabled={driveBusy} onClick={onConnect}>
              {drive.status === "none" ? "Connect Google Drive" : "Reconnect"}
            </button>
          )}
        </div>
      ) : (
        <>
          {mode === "folder" && (
            <form className={styles.link} onSubmit={addLink}>
              <label className={ui.field}>
                Folder ID or URL
                <input
                  className={ui.input}
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="Paste a link, or open the folder below"
                />
              </label>
              <button
                className={ui.secondary}
                type="submit"
                disabled={busy || !link.trim() || !ready}
              >
                Add folder
              </button>
            </form>
          )}
          {error && (
            <p role="alert" className={ui.alert}>
              {error}
            </p>
          )}
          <DrivePicker
            authFetch={authFetch}
            mode={mode}
            goesTo={goesTo}
            busy={busy}
            onSyncFolder={(id) => void sync(id)}
            onImported={(picked) => onImported(picked, tags)}
            onError={setError}
            tags={tags}
            ready={ready}
          />
        </>
      )}
    </Dialog>
  );
}
