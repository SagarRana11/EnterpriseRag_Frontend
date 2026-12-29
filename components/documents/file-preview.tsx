"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import ui from "@/components/ui/ui.module.css";

import styles from "./file-preview.module.css";

const OFFICE = "application/vnd.openxmlformats-officedocument.";
type Kind = "pdf" | "image" | "docx" | "pptx" | "xlsx" | "html" | "csv" | "text";

const BY_EXTENSION: Record<string, Kind> = {
  pdf: "pdf",
  docx: "docx",
  pptx: "pptx",
  xlsx: "xlsx",
  html: "html",
  htm: "html",
  csv: "csv",
  md: "text",
  txt: "text",
};

// The type decides; the name helps when the backend sends a generic type (it does for HTML).
export function previewKind(type: string, name: string): Kind | null {
  const mime = type.split(";")[0].trim();
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (mime === `${OFFICE}wordprocessingml.document`) return "docx";
  if (mime === `${OFFICE}presentationml.presentation`) return "pptx";
  if (mime === `${OFFICE}spreadsheetml.sheet`) return "xlsx";
  if (mime === "text/html") return "html";
  if (mime === "text/csv") return "csv";
  const named = BY_EXTENSION[name.split(".").pop()?.toLowerCase() ?? ""];
  if (mime === "" || mime === "application/octet-stream") return named ?? null;
  if (mime.startsWith("text/") || mime === "application/json") return named ?? "text";
  return null;
}

const MAX_ROWS = 500;

// Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF).
export function parseCsv(text: string, maxRows = Infinity): string[][] {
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
      if (rows.length >= maxRows) return rows;
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

export function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
  }
  // 0.1 + 0.2 is stored as 0.30000000000000004; spreadsheets show 15 digits at most.
  if (typeof value === "number") return String(Number(value.toPrecision(15)));
  return String(value);
}

type Sheet = { name: string; rows: string[][]; more: boolean };
const sheet = (name: string, rows: string[][]): Sheet => ({
  name,
  rows: rows.slice(0, MAX_ROWS),
  more: rows.length > MAX_ROWS,
});

type Rendered =
  | { kind: "loading" }
  | { kind: "pdf" | "image"; url: string }
  | { kind: "html"; html: string }
  | { kind: "text"; text: string }
  | { kind: "sheets"; sheets: Sheet[] }
  | { kind: "slides"; data: ArrayBuffer }
  | { kind: "none" };

// Stored documents may not load anything from the network, so opening one tells nobody.
const HTML_HEAD =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">` +
  "<style>body{font:15px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1.5rem}" +
  "img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid;padding:4px 8px}</style>";

async function load(name: string, type: string, blob: Blob): Promise<Rendered> {
  const kind = previewKind(type, name);
  switch (kind) {
    case "pdf":
      return {
        kind,
        url: URL.createObjectURL(new Blob([blob], { type: "application/pdf" })),
      };
    case "image":
      return { kind, url: URL.createObjectURL(blob) };
    case "docx": {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
      return { kind: "html", html: HTML_HEAD + value };
    }
    case "xlsx": {
      const { default: readExcelFile } = await import("read-excel-file/browser");
      const sheets = await readExcelFile(blob);
      return {
        kind: "sheets",
        sheets: sheets.map((s) =>
          sheet(
            s.sheet,
            s.data.slice(0, MAX_ROWS + 1).map((row) => row.map(cellText)),
          ),
        ),
      };
    }
    case "pptx":
      return { kind: "slides", data: await blob.arrayBuffer() };
    case "html":
      return { kind, html: HTML_HEAD + (await blob.text()) };
    case "csv":
      return { kind: "sheets", sheets: [sheet(name, parseCsv(await blob.text(), MAX_ROWS + 1))] };
    case "text":
      return { kind, text: await blob.text() };
    default:
      return { kind: "none" };
  }
}

function Sheets({ sheets, first }: { sheets: Sheet[]; first: number }) {
  const [active, setActive] = useState(first);
  const current = sheets[active] ?? sheets[0];
  if (!current) return <p className={styles.center}>This workbook has no sheets.</p>;
  return (
    <div className={styles.sheets}>
      {sheets.length > 1 && (
        <div className={styles.tabs} role="group" aria-label="Sheets">
          {sheets.map((s, i) => (
            <button
              key={i}
              type="button"
              className={styles.tab}
              aria-pressed={s === current}
              onClick={() => setActive(i)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {current.more && (
        <p className={styles.note}>
          {`Showing the first ${MAX_ROWS} rows. Download the file to see all of them.`}
        </p>
      )}
      {current.rows.length === 0 ? (
        <p className={styles.center}>This sheet is empty.</p>
      ) : (
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={current.name}>
          <table className={styles.table}>
            <tbody>
              {current.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type SlideViewer = { goToSlide: (index: number) => unknown; destroy: () => void };

function Slides({
  data,
  page,
  onFail,
}: {
  data: ArrayBuffer;
  page: number | null;
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<SlideViewer | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    let opened: SlideViewer | null = null;
    void (async () => {
      try {
        const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await import("@aiden0z/pptx-renderer");
        if (stop.signal.aborted || !box.current) return;
        // A child of its own, so a run that was stopped never touches the next one.
        const target = document.createElement("div");
        box.current.replaceChildren(target);
        const v = await PptxViewer.open(data, target, {
          zipLimits: RECOMMENDED_ZIP_LIMITS,
          externalMedia: "block",
          pdfjs: false,
          lazySlides: true,
          lazyMedia: true,
          scrollContainer: box.current,
          listOptions: { windowed: true, initialSlides: 4, batchSize: 4 },
          signal: stop.signal,
        });
        if (stop.signal.aborted) v.destroy();
        else {
          opened = v;
          setViewer(v);
        }
      } catch {
        if (!stop.signal.aborted) onFail();
      }
    })();
    return () => {
      stop.abort();
      opened?.destroy();
      setViewer(null);
    };
  }, [data, onFail]);

  useEffect(() => {
    if (viewer && page !== null) void viewer.goToSlide(page - 1);
  }, [viewer, page]);

  return (
    <>
      {!viewer && <p className={styles.center}>Loading preview…</p>}
      <div ref={box} className={styles.slides} data-ready={!!viewer} />
    </>
  );
}

// The original file inside the app, for every type that can be uploaded.
export function FilePreview({
  name,
  type,
  blob,
  page = null,
  fallback,
}: {
  name: string;
  type: string;
  blob: Blob;
  // The page, slide or sheet to show, counted from 1.
  page?: number | null;
  // Shown under the message when there is no preview, such as a download button.
  fallback?: ReactNode;
}) {
  const [view, setView] = useState<Rendered>({ kind: "loading" });
  const [fail] = useState(() => () => setView({ kind: "none" }));

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    load(name, type, blob)
      .then((r) => {
        if ("url" in r) {
          if (cancelled) URL.revokeObjectURL(r.url);
          else url = r.url;
        }
        if (!cancelled) setView(r);
      })
      .catch(() => !cancelled && fail());
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [name, type, blob, fail]);

  switch (view.kind) {
    case "loading":
      return <p className={styles.center}>Loading preview…</p>;
    case "pdf":
      return (
        <iframe
          key={page ?? 0}
          className={styles.frame}
          title={`Original: ${name}`}
          src={`${view.url}#toolbar=0&navpanes=0&scrollbar=1&view=FitH&page=${page ?? 1}`}
        />
      );
    case "html":
      return (
        // sandbox="": no scripts, forms or same-origin access for stored HTML.
        <iframe
          className={`${styles.frame} ${styles.paper}`}
          sandbox=""
          srcDoc={view.html}
          title={`Original: ${name}`}
        />
      );
    case "image":
      // eslint-disable-next-line @next/next/no-img-element
      return <img className={styles.image} src={view.url} alt={name} />;
    case "text":
      return <pre className={styles.text}>{view.text}</pre>;
    case "sheets":
      return (
        <Sheets
          key={page ?? 0}
          sheets={view.sheets}
          first={Math.min((page ?? 1) - 1, view.sheets.length - 1)}
        />
      );
    case "slides":
      return <Slides data={view.data} page={page} onFail={fail} />;
    default:
      return (
        <div className={`${styles.center} ${ui.muted}`}>
          <p>This file cannot be previewed.</p>
          {fallback}
        </div>
      );
  }
}
