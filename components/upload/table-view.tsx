import styles from "./upload.module.css";

const SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;

function cells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

type Table = { before: string; head: string[]; rows: string[][]; after: string };

// Parses text holding a markdown pipe table; returns null when there is none. Indexed table
// chunks start with their section path and caption, so text around the table is kept.
export function parseTable(text: string): Table | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const sep = lines.findIndex(
    (l, i) => i > 0 && l.includes("|") && SEPARATOR.test(l) && lines[i - 1].includes("|"),
  );
  if (sep < 0) return null;
  let end = sep + 1;
  while (end < lines.length && lines[end].includes("|")) end++;
  const head = cells(lines[sep - 1]);
  const rows = lines.slice(sep + 1, end).map((l) => {
    const r = cells(l);
    while (r.length < head.length) r.push("");
    return r.slice(0, head.length);
  });
  return {
    before: lines.slice(0, sep - 1).join("\n"),
    head,
    rows,
    after: lines.slice(end).join("\n"),
  };
}

export function TableView({ text }: { text: string }) {
  const table = parseTable(text);
  if (!table) return <div className={styles.table}>{text}</div>;
  return (
    <>
      {table.before && <div className={styles.tableText}>{table.before}</div>}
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
      {table.after && <div className={styles.tableText}>{table.after}</div>}
    </>
  );
}
