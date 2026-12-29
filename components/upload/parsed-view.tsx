"use client";

import { useState } from "react";

import ui from "@/components/ui/ui.module.css";

import { MermaidText } from "./mermaid-text";
import { TableView } from "./table-view";
import styles from "./upload.module.css";

export type ParsedElement = {
  kind: "heading" | "text" | "table" | "figure";
  text: string;
  page: number | null;
  section: string[];
};
export type ParsedDocument = {
  schema_version: number;
  page_count: number;
  elements: ParsedElement[];
};

const PAGE = 200; // keeps very long documents responsive

// FR-WEBUPLOAD-07: read-only view of the redacted parsed.json, as the backend returns it.
export function ParsedView({
  parsed,
  onPage,
}: {
  parsed: ParsedDocument;
  onPage?: (page: number) => void;
}) {
  const [raw, setRaw] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const hidden = parsed.elements.length - shown;
  const pages = parsed.page_count === 1 ? "1 page" : `${parsed.page_count} pages`;
  const count = parsed.elements.length === 1 ? "1 element" : `${parsed.elements.length} elements`;
  return (
    <div className={styles.parsed}>
      <div className={styles.head}>
        <span className={ui.muted}>{`${pages}, ${count}`}</span>
        <button type="button" className={ui.textButton} onClick={() => setRaw((r) => !r)}>
          {raw ? "Show elements" : "Show raw JSON"}
        </button>
      </div>
      {raw ? (
        <pre className={styles.raw}>{JSON.stringify(parsed, null, 2)}</pre>
      ) : (
        <ol className={styles.elements}>
          {parsed.elements.slice(0, shown).map((e, i) => (
            <li
              key={i}
              className={`${styles.element} ${onPage && e.page !== null ? styles.clickable : ""}`}
              onClick={onPage && e.page !== null ? () => onPage(e.page!) : undefined}
            >
              <div className={styles.meta}>
                <span className={styles.kind}>{e.kind}</span>
                {e.page !== null && <span>p. {e.page}</span>}
                {e.section.length > 0 && <span>{e.section.join(" › ")}</span>}
              </div>
              {e.kind === "table" ? <TableView text={e.text} /> : <MermaidText text={e.text} />}
            </li>
          ))}
        </ol>
      )}
      {!raw && hidden > 0 && (
        <button type="button" className={ui.textButton} onClick={() => setShown((n) => n + PAGE)}>
          {`Show ${Math.min(PAGE, hidden)} more (${hidden} hidden)`}
        </button>
      )}
    </div>
  );
}
