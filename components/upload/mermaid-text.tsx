"use client";

import { useEffect, useId, useState } from "react";

import { normalizeFlowchart } from "@/lib/upload/mermaid-normalize";

import styles from "./upload.module.css";

const FENCE = /```mermaid\s*\n([\s\S]*?)```/g;

type Part = { kind: "text"; value: string } | { kind: "mermaid"; value: string };

export function splitMermaid(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(FENCE)) {
    const before = text.slice(last, m.index).trim();
    if (before) parts.push({ kind: "text", value: before });
    parts.push({ kind: "mermaid", value: m[1].trim() });
    last = m.index + m[0].length;
  }
  const rest = text.slice(last).trim();
  if (rest || parts.length === 0) parts.push({ kind: "text", value: rest });
  return parts;
}

let ready: Promise<typeof import("mermaid").default> | null = null;
function loadMermaid() {
  ready ??= import("mermaid").then(({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "neutral" });
    return mermaid;
  });
  return ready;
}

function MermaidDiagram({ source }: { source: string }) {
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadMermaid()
      .then((mermaid) =>
        mermaid
          .render(id, source)
          .catch(() => mermaid.render(id + "s", normalizeFlowchart(source))),
      )
      .then(({ svg }) => alive && setSvg(svg))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [id, source]);

  if (failed || !svg) return <pre className={styles.raw}>{source}</pre>;
  // svg produced by mermaid with securityLevel "strict" (sanitized)
  return <div className={styles.mermaid} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function MermaidText({ text }: { text: string }) {
  const parts = splitMermaid(text);
  if (parts.length === 1 && parts[0].kind === "text") return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "mermaid" ? (
          <MermaidDiagram key={i} source={p.value} />
        ) : (
          <p key={i}>{p.value}</p>
        ),
      )}
    </>
  );
}
