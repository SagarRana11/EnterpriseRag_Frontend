"use client";

import { useState } from "react";

import home from "@/components/auth/home.module.css";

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

// FR-WEBSEARCH-04: rank, text, citation, scores, exactly as the backend returned them.
export function ResultCard({ hit, rank }: { hit: Hit; rank: number }) {
  const [open, setOpen] = useState(false);
  const c = hit.citation;
  const long = hit.text.length > CLAMP;
  const text = open || !long ? hit.text : `${hit.text.slice(0, CLAMP)}…`;
  const where = [
    `v${c.version}`,
    c.section.length ? c.section.join(" › ") : null,
    pages(c),
    c.timestamp_start != null
      ? `${clock(c.timestamp_start)}${c.timestamp_end != null ? `–${clock(c.timestamp_end)}` : ""}`
      : null,
  ].filter(Boolean);

  return (
    <article className={home.panel} aria-label={`Result ${rank}`}>
      <div className={styles.head}>
        <span className={styles.rank}>#{rank}</span>
        <span className={styles.title}>{c.title}</span>
        <span className={styles.file}>{c.filename}</span>
      </div>
      <p className={styles.where}>{where.join(" · ")}</p>
      <p className={styles.text}>{text}</p>
      {long && (
        <button type="button" className={styles.link} onClick={() => setOpen(!open)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
      <dl className={styles.scores}>
        <div>
          <dt>Fused</dt>
          <dd>{hit.scores.rrf.toFixed(4)}</dd>
        </div>
        <div>
          <dt>Rerank</dt>
          <dd>{hit.scores.rerank == null ? "—" : hit.scores.rerank.toFixed(4)}</dd>
        </div>
        <div>
          <dt>MMR rank</dt>
          <dd>{hit.scores.mmr_rank ?? "—"}</dd>
        </div>
      </dl>
    </article>
  );
}
