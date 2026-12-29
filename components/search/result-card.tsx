"use client";

import { useState } from "react";

import { FileGlyph } from "@/components/ui/file-glyph";
import ui from "@/components/ui/ui.module.css";
import { compactTables, excerpt } from "@/lib/search/excerpt";
import { highlight } from "@/lib/search/highlight";

import styles from "./search.module.css";
import type { Citation, Hit } from "./types";

const CLAMP = 600; // characters shown before "Show more"

function pages(c: Citation): string | null {
  if (c.page_start == null) return null;
  return c.page_end != null && c.page_end !== c.page_start
    ? `pp. ${c.page_start}–${c.page_end}`
    : `p. ${c.page_start}`;
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// FR-WEBSEARCH-04: rank, text, citation and scores as the backend returned them; only table
// padding is dropped for display.
export function ResultCard({ hit, rank, query }: { hit: Hit; rank: number; query: string }) {
  const [open, setOpen] = useState(false);
  const c = hit.citation;
  const full = compactTables(hit.text);
  const long = full.length > CLAMP;
  const part = excerpt(full, query, CLAMP);
  const text = open ? full : `${part.before ? "… " : ""}${part.text}${part.after ? "…" : ""}`;
  const where = [
    `v${c.version}`,
    c.section.length ? c.section.join(" › ") : null,
    pages(c),
    c.timestamp_start != null
      ? `${clock(c.timestamp_start)}${c.timestamp_end != null ? `–${clock(c.timestamp_end)}` : ""}`
      : null,
  ].filter(Boolean);

  return (
    <article className={styles.result} aria-label={`Result ${rank}`}>
      <FileGlyph type={c.filename} />
      <div>
        <h3 className={styles.title}>{c.title}</h3>
        <p className={styles.where}>
          {c.filename !== c.title && <span className={styles.file}>{c.filename}</span>}
          <span>{where.join(" · ")}</span>
        </p>
        <p className={styles.text}>
          {highlight(text, query).map((s, i) =>
            s.hit ? <mark key={i}>{s.text}</mark> : <span key={i}>{s.text}</span>,
          )}
        </p>
        {long && (
          <button type="button" className={ui.textButton} onClick={() => setOpen(!open)}>
            {open ? "Show less" : "Show more"}
          </button>
        )}
        <dl className={styles.scores}>
          <div>
            <dt>Rerank</dt>
            <dd>{hit.scores.rerank == null ? "—" : hit.scores.rerank.toFixed(4)}</dd>
          </div>
          <div>
            <dt>Fused</dt>
            <dd>{hit.scores.rrf.toFixed(4)}</dd>
          </div>
          <div>
            <dt>MMR rank</dt>
            <dd>{hit.scores.mmr_rank ?? "—"}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}
