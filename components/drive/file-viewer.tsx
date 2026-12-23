"use client";

import { useEffect, useState } from "react";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";

import styles from "./viewer.module.css";

export interface ViewerFile {
  title: string;
  mimeType: string;
  blob: Blob;
}

type Rendered =
  | { kind: "loading" }
  | { kind: "frame"; url: string }
  | { kind: "html"; html: string }
  | { kind: "text"; text: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "image"; url: string }
  | { kind: "none" };

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_ROWS = 500;

// Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF).
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (rows.length >= MAX_ROWS) return rows;
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

const DOC_CSS =
  "body{font:15px/1.6 Inter,system-ui,sans-serif;color:#1f2328;max-width:46rem;margin:2rem auto;padding:0 1.5rem}" +
  "img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #d0d7de;padding:4px 8px}";

async function render(file: ViewerFile): Promise<Rendered> {
  const m = file.mimeType;
  if (m === "application/pdf") {
    return { kind: "frame", url: URL.createObjectURL(new Blob([file.blob], { type: m })) };
  }
  if (m.startsWith("image/")) return { kind: "image", url: URL.createObjectURL(file.blob) };
  if (m === DOCX) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.blob.arrayBuffer() });
    return { kind: "html", html: `<style>${DOC_CSS}</style>${value}` };
  }
  if (m === "text/html") return { kind: "html", html: await file.blob.text() };
  if (m === "text/csv") return { kind: "table", rows: parseCsv(await file.blob.text()) };
  if (m.startsWith("text/")) return { kind: "text", text: await file.blob.text() };
  return { kind: "none" };
}

// In-app preview: nothing is downloaded unless the user asks for it.
export function FileViewer({ file, onClose }: { file: ViewerFile; onClose: () => void }) {
  const [view, setView] = useState<Rendered>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    render(file)
      .then((r) => {
        if ("url" in r) url = r.url;
        if (!cancelled) setView(r);
      })
      .catch(() => !cancelled && setView({ kind: "none" }));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const download = () => {
    const url = URL.createObjectURL(file.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.title;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={file.title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.bar}>
          <strong className={styles.title}>{file.title}</strong>
          <div className={styles.barActions}>
            <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={download}>
              Download
            </button>
            <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
              <Icon name="close" />
            </button>
          </div>
        </header>
        <div className={styles.body}>
          {view.kind === "loading" && <p className={styles.center}>Loading preview…</p>}
          {view.kind === "frame" && (
            <iframe className={styles.frame} src={view.url} title={file.title} />
          )}
          {view.kind === "html" && (
            // sandbox="" → no scripts, forms or same-origin access for stored HTML.
            <iframe className={styles.paper} sandbox="" srcDoc={view.html} title={file.title} />
          )}
          {view.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.image} src={view.url} alt={file.title} />
          )}
          {view.kind === "text" && <pre className={styles.text}>{view.text}</pre>}
          {view.kind === "table" && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <tbody>
                  {view.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {view.kind === "none" && (
            <div className={styles.center}>
              <p>No preview for this file type.</p>
              <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={download}>
                Download instead
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
