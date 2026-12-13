"use client";

import { useEffect, useState } from "react";

import { useSession } from "@/components/auth/session-provider";

import styles from "./workspace.module.css";

type Loaded =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; url: string; type: string; text?: string };

const TEXT_TYPES = /^text\/(plain|markdown|csv)|application\/json/;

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
        const type = blob.type || "application/octet-stream";
        const text = TEXT_TYPES.test(type) ? await blob.text() : undefined;
        if (alive) setDoc({ state: "ready", url, type, text });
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
  else if (doc.type === "application/pdf")
    body = (
      <iframe
        key={page ?? 0}
        className={styles.frame}
        title={`Original: ${name}`}
        src={`${doc.url}#toolbar=0&navpanes=0&scrollbar=1&view=FitH&page=${page ?? 1}`}
      />
    );
  else if (doc.type.startsWith("image/"))
    // eslint-disable-next-line @next/next/no-img-element
    body = <img className={styles.image} src={doc.url} alt={name} />;
  else if (doc.text !== undefined) body = <pre className={styles.textDoc}>{doc.text}</pre>;
  else
    body = (
      <div className={styles.viewerEmpty}>
        <p>No inline preview for this file type.</p>
        <a className={styles.download} href={doc.url} download={name}>
          Download original
        </a>
      </div>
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
