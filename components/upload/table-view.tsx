import styles from "./upload.module.css";

const SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;

function cells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

// Parses a markdown pipe table; returns null when the text is not one.
export function parseTable(text: string): { head: string[]; rows: string[][] } | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2 || !lines.every((l) => l.includes("|"))) return null;
  const sep = lines.findIndex((l) => SEPARATOR.test(l));
  if (sep !== 1) return null;
  const head = cells(lines[0]);
  const rows = lines.slice(2).map((l) => {
    const r = cells(l);
    while (r.length < head.length) r.push("");
    return r.slice(0, head.length);
  });
  return { head, rows };
}

export function TableView({ text }: { text: string }) {
  const table = parseTable(text);
  if (!table) return <div className={styles.table}>{text}</div>;
  return (
    <div className={styles.tableWrap}>
      <table className={styles.grid}>
        <thead>
          <tr>
            {table.head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
