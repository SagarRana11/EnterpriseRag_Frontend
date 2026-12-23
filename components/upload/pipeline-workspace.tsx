"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icons";
import {
  CHUNK_TOKENS,
  groupIndexed,
  type IndexedChunk,
  previewChunks,
} from "@/lib/upload/chunk-preview";

import { type CheckResult, CheckList } from "./check-list";
import { DocumentViewer } from "./document-viewer";
import { MermaidText } from "./mermaid-text";
import { type ParsedDocument, ParsedView } from "./parsed-view";
import { TableView } from "./table-view";
import styles from "./workspace.module.css";

type Tone = "ok" | "warn" | "bad" | "dim";
type StageId = "upload" | "checks" | "parsed" | "chunks";

type IndexInfo = {
  index_status: "pending" | "indexing" | "indexed" | "failed" | null;
  chunk_count: number | null;
};

function checkTone(checks: CheckResult[]): { tone: Tone; text: string } {
  const n = (r: CheckResult["result"]) => checks.filter((c) => c.result === r).length;
  if (n("failed")) return { tone: "bad", text: `${n("failed")} failed` };
  if (n("pending")) return { tone: "dim", text: `${n("pending")} pending` };
  const parts = [`${n("passed")} passed`];
  if (n("issue_found")) parts.push(`${n("issue_found")} issue${n("issue_found") > 1 ? "s" : ""}`);
  return { tone: n("issue_found") ? "warn" : "ok", text: parts.join(" · ") };
}

function Stage({
  index,
  title,
  status,
  tone,
  open,
  onToggle,
  last,
  children,
}: {
  index: number;
  title: string;
  status: string;
  tone: Tone;
  open: boolean;
  onToggle: () => void;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={styles.stage}>
      <div className={styles.rail} aria-hidden>
        <span className={`${styles.dot} ${styles[tone]}`}>{index}</span>
        {!last && <span className={styles.line} />}
      </div>
      <div className={styles.stageBody}>
        <button type="button" className={styles.stageHead} aria-expanded={open} onClick={onToggle}>
          <span className={styles.stageTitle}>{title}</span>
          <span className={`${styles.badge} ${styles[tone]}`}>{status}</span>
          <span className={styles.chevron}>
            <Icon name="chevron" size={15} />
          </span>
        </button>
        {open && <div className={styles.stageContent}>{children}</div>}
      </div>
    </li>
  );
}

export function PipelineWorkspace({
  name,
  size,
  documentId,
  versionId,
  checks,
  parsed,
}: {
  name: string;
  size: string;
  documentId: string;
  versionId: string;
  checks: CheckResult[];
  parsed: ParsedDocument;
}) {
  const { authFetch } = useSession();
  const [open, setOpen] = useState<Set<StageId>>(new Set(["parsed"]));
  const [page, setPage] = useState<number | null>(null);
  const [index, setIndex] = useState<IndexInfo | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<number>>(new Set([0]));
  const [indexed, setIndexed] = useState<IndexedChunk[] | null>(null);
  // Real indexed chunks once they exist; the client preview only until then.
  const real = indexed !== null && indexed.length > 0;
  const groups = useMemo(
    () => (real ? groupIndexed(indexed) : previewChunks(parsed)),
    [real, indexed, parsed],
  );
  const total = groups.reduce((n, g) => n + g.chunks.length, 0);

  useEffect(() => {
    let alive = true;
    authFetch(`/api/documents/${documentId}`)
      .then((r) => (r.ok ? (r.json() as Promise<IndexInfo>) : null))
      .then(
        (d) =>
          alive &&
          d &&
          setIndex({ index_status: d.index_status ?? null, chunk_count: d.chunk_count ?? null }),
      )
      .catch(() => undefined);
    authFetch(`/api/documents/${documentId}/chunks`)
      .then((r) => (r.ok ? (r.json() as Promise<{ chunks: IndexedChunk[] }>) : null))
      .then((d) => alive && Array.isArray(d?.chunks) && setIndexed(d.chunks))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [authFetch, documentId]);

  const toggle = (id: StageId) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const toggleGroup = (i: number) =>
    setOpenGroups((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  const ct = checkTone(checks);
  const indexTone: Tone =
    index?.index_status === "indexed" ? "ok" : index?.index_status === "failed" ? "bad" : "dim";
  const indexText = index?.index_status
    ? `${index.index_status}${index.chunk_count ? ` · ${index.chunk_count} chunks` : ""}`
    : `${total} chunks (preview)`;

  return (
    <div className={styles.workspace}>
      <ol className={styles.stages} aria-label="Processing pipeline">
        <Stage
          index={1}
          title="Upload"
          status="stored"
          tone="ok"
          open={open.has("upload")}
          onToggle={() => toggle("upload")}
        >
          <dl className={styles.facts}>
            <dt>File</dt>
            <dd>{name}</dd>
            <dt>Size</dt>
            <dd>{size}</dd>
            <dt>Document</dt>
            <dd className={styles.mono}>{documentId}</dd>
            <dt>Version</dt>
            <dd className={styles.mono}>{versionId}</dd>
          </dl>
        </Stage>
        <Stage
          index={2}
          title="Security and quality checks"
          status={ct.text}
          tone={ct.tone}
          open={open.has("checks")}
          onToggle={() => toggle("checks")}
        >
          <CheckList checks={checks} />
        </Stage>
        <Stage
          index={3}
          title="Parsed content"
          status={`${parsed.page_count} pages · ${parsed.elements.length} elements`}
          tone="ok"
          open={open.has("parsed")}
          onToggle={() => toggle("parsed")}
        >
          <ParsedView parsed={parsed} onPage={setPage} />
        </Stage>
        <Stage
          index={4}
          title="Chunking"
          status={indexText}
          tone={indexTone}
          open={open.has("chunks")}
          onToggle={() => toggle("chunks")}
          last
        >
          <p className={styles.note}>
            {real
              ? `${total} indexed chunks in ${groups.length} section groups, as stored for retrieval.`
              : `Preview (estimated): ${total} chunks in ${groups.length} section groups. Shown until the document is indexed; small sibling sections merge under their parent, tables stand alone, text packs to ~${CHUNK_TOKENS} tokens.`}
          </p>
          <ul className={styles.groups}>
            {groups.map((g, i) => (
              <li key={i} className={styles.group}>
                <button
                  type="button"
                  className={styles.groupHead}
                  aria-expanded={openGroups.has(i)}
                  onClick={() => toggleGroup(i)}
                >
                  <span className={styles.chevron}>
                    <Icon name="chevron" size={15} />
                  </span>
                  <span className={styles.groupTitle}>
                    {g.section.length ? g.section.join(" › ") : "(no section)"}
                  </span>
                  <span className={styles.pill}>
                    {g.chunks.length === 1 ? "1 chunk" : `${g.chunks.length} chunks`}
                  </span>
                </button>
                {openGroups.has(i) && (
                  <ol className={styles.chunks}>
                    {g.chunks.map((c, j) => (
                      <li key={j} className={styles.chunk}>
                        <button
                          type="button"
                          className={styles.chunkMeta}
                          onClick={() => c.pageStart !== null && setPage(c.pageStart)}
                          title="Show in document"
                        >
                          <span className={styles.kindTag}>{c.kind}</span>
                          <span>{`#${j + 1}`}</span>
                          {c.pageStart !== null && (
                            <span>
                              {c.pageStart === c.pageEnd
                                ? `p. ${c.pageStart}`
                                : `pp. ${c.pageStart}–${c.pageEnd}`}
                            </span>
                          )}
                          <span className={styles.tokens}>
                            <span className={styles.meter}>
                              <span
                                style={{
                                  width: `${Math.min(100, (c.tokens / CHUNK_TOKENS) * 100)}%`,
                                }}
                              />
                            </span>
                            {`~${c.tokens} tok`}
                          </span>
                        </button>
                        <div className={styles.chunkText}>
                          {c.kind === "table" ? (
                            <TableView text={c.text} />
                          ) : (
                            <MermaidText text={c.text} />
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            ))}
          </ul>
        </Stage>
      </ol>
      <DocumentViewer documentId={documentId} versionId={versionId} name={name} page={page} />
    </div>
  );
}
