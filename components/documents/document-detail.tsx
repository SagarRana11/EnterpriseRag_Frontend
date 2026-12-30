"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import type { ParsedDocument } from "@/components/upload/parsed-view";
import { type NoParsed, PipelineWorkspace } from "@/components/upload/pipeline-workspace";
import { formatSize } from "@/lib/documents";
import { scanned } from "@/lib/upload/stage";

import { sourceName, statusOf } from "./document-table";
import styles from "./documents-page.module.css";
import { RiskActions } from "./risk-actions";
import type { AuthFetch, Row } from "./use-documents";

type Parsed = { versionId: string; data: ParsedDocument | null };

// FR-WEBDOCS-05, FR-WEBDOCS-06: one document over the full width: how far it got on the left, the
// original on the right.
export function DocumentDetail({
  authFetch,
  row,
  backTo,
  filedUnder,
  canManage,
  reviewId,
  reviewOn,
  onBack,
  onChanged,
}: {
  authFetch: AuthFetch;
  row: Row;
  // The list the document was opened from, in words.
  backTo: string;
  filedUnder?: string;
  canManage: boolean;
  // Only when the caller may open the review of this version (FR-WEBPII-10).
  reviewId?: string;
  reviewOn: boolean;
  onBack: () => void;
  onChanged: () => Promise<boolean>;
}) {
  const { doc, risk } = row;
  const version = doc.latest_version;
  const versionId = version?.id;
  const heading = useRef<HTMLHeadingElement>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);

  // The list it replaces is gone, so reading starts here.
  useEffect(() => heading.current?.focus(), []);

  const checks = version?.checks ?? [];
  const status = version?.status;
  // Stored once every check is over (D-0208); a rejected version's output is deleted.
  const running = status === "pending" || status === "processing";
  const waiting = status === "awaiting_review";
  const available =
    !running &&
    !waiting &&
    status !== "rejected" &&
    checks.some((c) => c.name === "parsing" && c.result === "passed");

  useEffect(() => {
    if (!available || !versionId) return;
    let alive = true;
    void (async () => {
      let data: ParsedDocument | null = null;
      try {
        const resp = await authFetch(`/api/documents/${doc.id}/versions/${versionId}/parsed`);
        if (resp.ok) data = (await resp.json()) as ParsedDocument;
      } catch {
        // Said below.
      }
      if (alive) setParsed({ versionId, data });
    })();
    return () => {
      alive = false;
    };
  }, [authFetch, available, doc.id, versionId]);

  const loaded = available && parsed?.versionId === versionId ? parsed : null;
  const noParsed: NoParsed = running
    ? "waiting"
    : waiting
      ? "review"
      : !available
        ? "none"
        : loaded
          ? "error"
          : "loading";
  const shown = statusOf(row);
  const size = version?.size_bytes === undefined ? "" : formatSize(version.size_bytes);

  return (
    <article className={styles.detail} aria-label={doc.title}>
      <header className={styles.detailHead}>
        <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={onBack}>
          <Icon name="back" size={16} />
          {backTo}
        </button>
        <FileGlyph type={version?.mime_type ?? doc.title} />
        <h2 ref={heading} tabIndex={-1}>
          {doc.title}
        </h2>
        <span className={ui.muted}>
          {[filedUnder, sourceName(doc.source), size].filter(Boolean).join(", ")}
        </span>
        <span className={ui.status} data-tone={shown.tone} aria-live="polite">
          {shown.text}
        </span>
        {reviewId && (
          <Link className={`${ui.secondary} ${ui.small}`} href={`/reviews?open=${reviewId}`}>
            Open review
          </Link>
        )}
      </header>
      {row.stage.note && <p className={ui.muted}>{row.stage.note}</p>}
      {version && versionId ? (
        <>
          <RiskActions
            name={doc.title}
            documentId={doc.id}
            versionId={versionId}
            risk={risk}
            canManage={canManage}
            reviewOn={reviewOn}
            onChanged={onChanged}
          />
          <PipelineWorkspace
            name={version.filename ?? doc.title}
            size={size}
            documentId={doc.id}
            versionId={versionId}
            checks={checks}
            parsed={loaded?.data ?? null}
            noParsed={noParsed}
            stage={row.stage.text}
            original={!canManage ? "hidden" : scanned(version) ? "show" : "waiting"}
          />
        </>
      ) : (
        <p className={ui.empty}>This document has no stored version yet.</p>
      )}
    </article>
  );
}
