"use client";

import { useEffect, useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { FilePreview } from "@/components/documents/file-preview";

import styles from "./workspace.module.css";

type Loaded =
  { state: "loading" } | { state: "error" } | { state: "ready"; url: string; blob: Blob };

// Right pane: the stored original, fetched with the session token (not a bare link).
export function DocumentViewer({
  documentId,
  versionId,
  name,
  page,
}: {
  documentId: string;
  versionId: string;
  name: string;
  page: number | null;
}) {
  const { authFetch } = useSession();
  const [doc, setDoc] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    void (async () => {
      try {
        const resp = await authFetch(`/api/documents/${documentId}/versions/${versionId}/original`);
        if (!resp.ok) throw new Error(String(resp.status));
        const blob = await resp.blob();
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setDoc({ state: "ready", url, blob });
      } catch {
        if (alive) setDoc({ state: "error" });
      }
    })();
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [authFetch, documentId, versionId]);

  let body;
  if (doc.state === "loading") body = <div className={styles.viewerEmpty}>Loading document…</div>;
  else if (doc.state === "error")
    body = <div className={styles.viewerEmpty}>Original document unavailable.</div>;
  else
    body = (
      <FilePreview
        name={name}
        type={doc.blob.type}
        blob={doc.blob}
        page={page}
        fallback={
          <a className={styles.download} href={doc.url} download={name}>
            Download original
          </a>
        }
      />
    );

  return (
    <aside className={styles.viewer} aria-label="Original document">
      <header className={styles.viewerHead}>
        <span className={styles.viewerTitle}>{name}</span>
        {page !== null && <span className={styles.pill}>p. {page}</span>}
        {doc.state === "ready" && (
          <a className={styles.viewerLink} href={doc.url} download={name}>
            Download
          </a>
        )}
      </header>
      <div className={styles.viewerBody}>{body}</div>
    </aside>
  );
}
