// Rebuilds LLM-written flowchart source into strict Mermaid: every node gets an
// ID and a quoted label, so punctuation (; , ( ) / 1.) and PII tokens such as
// "<PERSON>" in labels can no longer break the parser.

const ARROW = /\s*(<?(?:-->|---|-\.->|-\.-|==>|===|--o|--x)>?)\s*(?:\|([^|]*)\|\s*)?/;
const SHAPES: [string, string][] = [
  ["([", "])"],
  ["[[", "]]"],
  ["[(", ")]"],
  ["((", "))"],
  ["{{", "}}"],
  ["[", "]"],
  ["(", ")"],
  ["{", "}"],
  [">", "]"],
];

function cleanLabel(raw: string): string {
  return raw
    .trim()
    .replace(/^"(.*)"$/s, "$1")
    .replace(/<([A-Z][A-Z_]*)>/g, "$1")
    .replace(/"/g, "#quot;")
    .replace(/\s+/g, " ");
}

type Node = { id: string; open: string; close: string; label: string };

class Ids {
  private byLabel = new Map<string, string>();
  private used = new Set<string>();
  private n = 0;
  claim(id: string) {
    this.used.add(id);
  }
  forLabel(label: string): string {
    const known = this.byLabel.get(label);
    if (known) return known;
    let id: string;
    do id = `n${++this.n}`;
    while (this.used.has(id));
    this.used.add(id);
    this.byLabel.set(label, id);
    return id;
  }
}

// Parses one node at the start of s: `ID`, `ID[label]`, `[label]` (any shape).
function parseNode(s: string, ids: Ids): { node: Node; rest: string } | null {
  s = s.trimStart();
  const idMatch = /^([A-Za-z_][\w-]*)/.exec(s);
  let id = idMatch ? idMatch[1] : "";
  const after = s.slice(id.length);
  for (const [open, close] of SHAPES) {
    if (!after.startsWith(open)) continue;
    // Label runs to the last closer before the next arrow (or end of line).
    const arrowAt = after.slice(open.length).search(ARROW);
    const span = arrowAt === -1 ? after : after.slice(0, open.length + arrowAt);
    const end = span.lastIndexOf(close);
    if (end < open.length) continue;
    const label = cleanLabel(span.slice(open.length, end));
    if (id) ids.claim(id);
    else id = ids.forLabel(label);
    return { node: { id, open, close, label }, rest: after.slice(end + close.length) };
  }
  if (!id) return null;
  ids.claim(id);
  return { node: { id, open: "", close: "", label: "" }, rest: after };
}

const fmt = (n: Node) => (n.open ? `${n.id}${n.open}"${n.label}"${n.close}` : n.id);

function rebuildLine(line: string, ids: Ids): string | null {
  const parts: string[] = [];
  const first = parseNode(line, ids);
  if (!first) return null;
  parts.push(fmt(first.node));
  let rest = first.rest;
  while (rest.trim()) {
    const a = ARROW.exec(rest);
    if (!a || a.index !== 0) return null;
    rest = rest.slice(a[0].length);
    const next = parseNode(rest, ids);
    if (!next) return null;
    const edge = a[2] !== undefined ? `${a[1]}|"${cleanLabel(a[2])}"|` : a[1];
    parts.push(edge, fmt(next.node));
    rest = next.rest;
  }
  return parts.join(" ");
}

const KEEP = /^(%%|classDef\b|class\b|style\b|linkStyle\b|click\b|subgraph\b|end\b|direction\b)/;

export function normalizeFlowchart(source: string): string {
  const lines = source.split("\n");
  const header = lines.findIndex((l) => l.trim());
  if (header === -1 || !/^\s*(graph|flowchart)\b/i.test(lines[header])) return source;
  const ids = new Ids();
  const out = [lines[header].trim().replace(/;$/, "")];
  for (const raw of lines.slice(header + 1)) {
    const line = raw.trim().replace(/;$/, "");
    if (!line) continue;
    if (KEEP.test(line)) {
      out.push("  " + line);
      continue;
    }
    const rebuilt = rebuildLine(line, ids);
    if (rebuilt) out.push("  " + rebuilt);
    // Lines that cannot be parsed are dropped rather than failing the diagram.
  }
  return out.join("\n");
}
