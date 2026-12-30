"use client";

import Link from "next/link";

import { DocumentAccess } from "@/components/access/document-access";
import { FileGlyph } from "@/components/ui/file-glyph";
import ui from "@/components/ui/ui.module.css";
import { ago, riskOpen } from "@/lib/documents";
import type { Stage } from "@/lib/upload/stage";

import styles from "./documents-page.module.css";
import type { AuthFetch, Row } from "./use-documents";

export type Status = Pick<Stage, "text" | "tone">;

// A file on its way in, or one that did not make it: not a document yet.
export type Incoming = {
  key: string;
  name: string;
  source: string;
  status: Status;
  error?: string;
  note?: string;
  filedUnder?: string;
};

export const sourceName = (source: string) => (source === "gdrive" ? "Google Drive" : "Upload");

export const statusOf = (row: Row): Status =>
  // FR-WEBPII-08: a review takes as long as people take.
  row.late && row.doc.latest_version?.status !== "awaiting_review"
    ? { text: "Still processing; check later", tone: "warn" }
    : row.stage;

// FR-WEBDOCS-02: files from the computer and from Google Drive in one list.
export function DocumentTable({
  authFetch,
  incoming,
  rows,
  notes,
  canManage,
  reviews,
  onOpen,
  onDelete,
  onAccessSaved,
}: {
  authFetch: AuthFetch;
  incoming: Incoming[];
  rows: Row[];
  // By document id.
  notes: ReadonlyMap<string, string>;
  canManage: (row: Row) => boolean;
  // Review ids by version id, only of those the caller may open.
  reviews: ReadonlyMap<string, string>;
  onOpen: (row: Row) => void;
  onDelete: (row: Row) => void;
  onAccessSaved: () => void;
}) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Status</th>
            <th scope="col">Department and access</th>
            <th scope="col" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {incoming.map((f) => (
            <tr key={f.key} aria-label={f.name}>
              <td>
                <span className={styles.docName}>
                  <FileGlyph type={f.name} />
                  <span>
                    {f.name}
                    <span className={styles.note}>{f.source}</span>
                    {f.error && (
                      <span className={styles.problem} role="alert">
                        {f.error}
                      </span>
                    )}
                    {f.note && <span className={styles.note}>{f.note}</span>}
                  </span>
                </span>
              </td>
              <td>
                <span className={ui.status} data-tone={f.status.tone} aria-live="polite">
                  {f.status.text}
                </span>
              </td>
              <td className={styles.access}>{f.filedUnder}</td>
              <td />
            </tr>
          ))}
          {rows.map((row) => {
            const { doc } = row;
            const status = statusOf(row);
            const review = reviews.get(doc.latest_version?.id ?? "");
            return (
              <tr key={doc.id} aria-label={doc.title}>
                <td>
                  <span className={styles.docName}>
                    <FileGlyph type={doc.latest_version?.mime_type ?? doc.title} />
                    <span>
                      <button type="button" className={styles.nameLink} onClick={() => onOpen(row)}>
                        {doc.title}
                      </button>
                      <span className={styles.note}>
                        {sourceName(doc.source)}
                        {doc.updated_at && `, updated ${ago(doc.updated_at)}`}
                      </span>
                      {notes.has(doc.id) && (
                        <span className={styles.note}>{notes.get(doc.id)}</span>
                      )}
                      {row.stage.note && <span className={styles.note}>{row.stage.note}</span>}
                    </span>
                  </span>
                </td>
                <td>
                  <span className={styles.states}>
                    <span className={ui.status} data-tone={status.tone} aria-live="polite">
                      {status.text}
                    </span>
                    {riskOpen(row.risk) && (
                      <span className={ui.status} data-tone="warn">
                        Needs review
                      </span>
                    )}
                  </span>
                </td>
                <td className={styles.access}>
                  {doc.department_ids && doc.classification && (
                    <DocumentAccess
                      authFetch={authFetch}
                      documentId={doc.id}
                      title={doc.title}
                      departmentIds={doc.department_ids}
                      classification={doc.classification}
                      onSaved={onAccessSaved}
                    />
                  )}
                </td>
                <td className={styles.actions}>
                  {review && (
                    <Link
                      className={`${ui.secondary} ${ui.small}`}
                      href={`/reviews?open=${review}`}
                      aria-label={`Open review of ${doc.title}`}
                    >
                      Open review
                    </Link>
                  )}
                  <button
                    type="button"
                    className={`${ui.ghost} ${ui.small}`}
                    aria-label={`Open ${doc.title}`}
                    onClick={() => onOpen(row)}
                  >
                    Open
                  </button>
                  {canManage(row) && (
                    <button
                      type="button"
                      className={`${ui.ghost} ${ui.small}`}
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => onDelete(row)}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
