"use client";

import { useCallback, useEffect, useState } from "react";

import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { type AccessTags, tagsReady } from "@/lib/access/tags";

import styles from "./drive.module.css";

export interface DriveItem {
  id: string;
  name: string;
  mime_type: string;
  is_folder: boolean;
  supported: boolean;
  size: number | null;
  modified_time: string;
}
type Crumb = { id: string; name: string };
type Notify = (kind: "ok" | "error", text: string) => void;
type AuthFetch = (input: string, init?: RequestInit) => Promise<Response>;
type View = "grid" | "list";

const MAX_PICK = 50;

function sizeLabel(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ItemIcon({ item }: { item: DriveItem }) {
  return item.is_folder ? (
    <span className={styles.folder}>
      <Icon name="drive" size={26} />
    </span>
  ) : (
    <FileGlyph type={item.mime_type} />
  );
}

// D-0060: Finder-style browser for the connected Drive; pick files to import.
export function DrivePicker({
  authFetch,
  notify,
  onAddFolder,
  tags,
}: {
  authFetch: AuthFetch;
  notify: Notify;
  onAddFolder?: (folderId: string) => void;
  tags: AccessTags;
}) {
  const [path, setPath] = useState<Crumb[]>([{ id: "root", name: "My Drive" }]);
  const [forward, setForward] = useState<Crumb[]>([]);
  const [items, setItems] = useState<DriveItem[]>([]);
  const [picked, setPicked] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<View>("grid");
  const [query, setQuery] = useState("");
  const current = path[path.length - 1];

  const load = useCallback(
    async (folder: string) => {
      setLoading(true);
      setFailed(false);
      try {
        const resp = await authFetch(
          `/api/connectors/gdrive/browse?folder_id=${encodeURIComponent(folder)}`,
        );
        if (!resp.ok) {
          setFailed(true);
          setItems([]);
          return;
        }
        setItems((await resp.json()) as DriveItem[]);
      } finally {
        setLoading(false);
      }
    },
    [authFetch],
  );

  useEffect(() => {
    // Deferred so state changes happen in an async callback.
    const t = setTimeout(() => void load(current.id), 0);
    return () => clearTimeout(t);
  }, [current.id, load]);

  const open = (item: DriveItem) => {
    setForward([]);
    setQuery("");
    setPath((p) => [...p, { id: item.id, name: item.name }]);
  };
  const jump = (index: number) => {
    setForward(path.slice(index + 1).reverse());
    setPath((p) => p.slice(0, index + 1));
  };
  const back = () => jump(path.length - 2);
  const ahead = () => {
    const next = forward[forward.length - 1];
    if (!next) return;
    setForward((f) => f.slice(0, -1));
    setPath((p) => [...p, next]);
  };

  const toggle = (item: DriveItem) =>
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(item.id)) next.delete(item.id);
      else if (next.size < MAX_PICK) next.set(item.id, item.name);
      return next;
    });

  const importPicked = async () => {
    setImporting(true);
    try {
      const resp = await authFetch("/api/connectors/gdrive/import", {
        method: "POST",
        // FR-WEBACC-02: imported files are filed under the tags chosen above.
        body: JSON.stringify({
          file_ids: [...picked.keys()],
          department_ids: tags.departmentIds,
          classification: tags.classification,
        }),
      });
      if (resp.ok) {
        notify(
          "ok",
          `Import of ${picked.size} file(s) queued. Documents appear below as they are processed.`,
        );
        setPicked(new Map());
      } else {
        notify("error", "Import failed to start.");
      }
    } finally {
      setImporting(false);
    }
  };

  const q = query.trim().toLowerCase();
  const shown = (q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items)
    .slice()
    .sort((a, b) => Number(b.is_folder) - Number(a.is_folder) || a.name.localeCompare(b.name));

  return (
    <section aria-label="Browse Drive">
      <div className={ui.sectionHead}>
        <h2>Browse Drive</h2>
        <button
          className={ui.button}
          type="button"
          disabled={importing || picked.size === 0 || !tagsReady(tags)}
          onClick={() => void importPicked()}
        >
          Import selected ({picked.size})
        </button>
      </div>

      <div className={styles.finder}>
        <div className={styles.toolbar}>
          <div className={styles.navBtns}>
            <button
              type="button"
              className={ui.iconButton}
              aria-label="Back"
              disabled={path.length < 2}
              onClick={back}
            >
              <Icon name="back" />
            </button>
            <button
              type="button"
              className={ui.iconButton}
              aria-label="Forward"
              disabled={forward.length === 0}
              onClick={ahead}
            >
              <Icon name="chevron" />
            </button>
          </div>
          <nav aria-label="Drive path" className={styles.crumbs}>
            {path.map((c, i) => (
              <span key={`${c.id}-${i}`}>
                {i > 0 && <span className={ui.muted}> › </span>}
                {i === path.length - 1 ? (
                  <strong>{c.name}</strong>
                ) : (
                  <button type="button" className={styles.crumb} onClick={() => jump(i)}>
                    {c.name}
                  </button>
                )}
              </span>
            ))}
          </nav>
          <input
            className={`${ui.input} ${styles.filter}`}
            type="search"
            aria-label="Filter this folder"
            placeholder="Filter this folder"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className={styles.navBtns} role="group" aria-label="View">
            <button
              type="button"
              className={ui.iconButton}
              aria-pressed={view === "grid"}
              aria-label="Icon view"
              onClick={() => setView("grid")}
            >
              <Icon name="grid" />
            </button>
            <button
              type="button"
              className={ui.iconButton}
              aria-pressed={view === "list"}
              aria-label="List view"
              onClick={() => setView("list")}
            >
              <Icon name="list" />
            </button>
          </div>
          {onAddFolder && current.id !== "root" && (
            <button
              type="button"
              className={`${ui.secondary} ${ui.small}`}
              disabled={!tagsReady(tags)}
              onClick={() => onAddFolder(current.id)}
            >
              Sync this folder
            </button>
          )}
        </div>

        <div className={styles.pane}>
          {loading ? (
            <p className={ui.muted}>Loading…</p>
          ) : failed ? (
            <p className={ui.muted}>Could not load this folder.</p>
          ) : shown.length === 0 ? (
            <p className={ui.muted}>{q ? "No matches." : "This folder is empty."}</p>
          ) : (
            <ul className={view === "grid" ? styles.grid : styles.rows}>
              {shown.map((item) => {
                const selected = picked.has(item.id);
                const cls = [
                  styles.tile,
                  selected ? styles.selected : "",
                  !item.is_folder && !item.supported ? styles.disabled : "",
                ].join(" ");
                return (
                  <li key={item.id} className={cls}>
                    {item.is_folder ? (
                      <button
                        type="button"
                        className={styles.tileHit}
                        onClick={() => open(item)}
                        title={item.name}
                      >
                        <ItemIcon item={item} />
                        <span className={styles.name}>{item.name}</span>
                      </button>
                    ) : (
                      <label className={styles.tileHit} title={item.name}>
                        <input
                          type="checkbox"
                          className={styles.check}
                          aria-label={
                            item.supported ? item.name : `${item.name} (unsupported type)`
                          }
                          disabled={!item.supported}
                          checked={selected}
                          onChange={() => toggle(item)}
                        />
                        <ItemIcon item={item} />
                        <span className={styles.name}>{item.name}</span>
                        <span className={styles.meta}>
                          {item.supported ? sizeLabel(item.size) : "unsupported"}
                        </span>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      {picked.size >= MAX_PICK && <p className={ui.muted}>Up to {MAX_PICK} files per import.</p>}
    </section>
  );
}
