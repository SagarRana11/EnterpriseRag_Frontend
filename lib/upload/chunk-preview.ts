import type { ParsedDocument, ParsedElement } from "@/components/upload/parsed-view";

// Mirrors backend chunker.py (FR-CHK-03) closely enough for a preview: chunks never cross a
// section except that small sibling sections merge under their parent (FR-CHK-13/14), tables
// and long figure descriptions stand alone (FR-CHK-15), text is packed greedily to the budget. Tokens are
// estimated (~4 chars each); the indexed chunk count from the server is authoritative.
export const CHUNK_TOKENS = 512;
export const CHUNK_MIN_SECTION_TOKENS = 100;

export type PreviewChunk = {
  kind: "text" | "table";
  text: string;
  tokens: number;
  pageStart: number | null;
  pageEnd: number | null;
};
export type ChunkGroup = { section: string[]; chunks: PreviewChunk[] };

export const estimateTokens = (s: string) => Math.max(1, Math.ceil(s.trim().length / 4));

type Piece = { text: string; page: number | null };

function split(text: string, max: number): string[] {
  if (estimateTokens(text) <= max) return [text];
  for (const sep of [/(?<=\n\n)/, /(?<=\n)/, /(?<=[.!?])\s+/, /(?<= )/]) {
    const parts = text.split(sep).filter(Boolean);
    if (parts.length > 1) return parts.flatMap((p) => split(p, max));
  }
  const out: string[] = [];
  for (let i = 0; i < text.length; i += max * 4) out.push(text.slice(i, i + max * 4));
  return out;
}

function chunk(pieces: Piece[], kind: PreviewChunk["kind"]): PreviewChunk {
  const text = pieces
    .map((p) => p.text)
    .join(kind === "text" ? "\n\n" : "\n")
    .trim();
  const pages = pieces.map((p) => p.page).filter((p): p is number => p !== null);
  return {
    kind,
    text,
    tokens: estimateTokens(text),
    pageStart: pages.length ? Math.min(...pages) : null,
    pageEnd: pages.length ? Math.max(...pages) : null,
  };
}

function packText(els: ParsedElement[], max: number): PreviewChunk[] {
  const pieces = els.flatMap((e) =>
    split(e.text.trim(), max).map((t) => ({ text: t, page: e.page })),
  );
  const out: PreviewChunk[] = [];
  let cur: Piece[] = [];
  for (const p of pieces) {
    const next = [...cur, p];
    if (cur.length && estimateTokens(next.map((x) => x.text).join("\n\n")) > max) {
      out.push(chunk(cur, "text"));
      cur = [p];
    } else cur = next;
  }
  if (cur.length) out.push(chunk(cur, "text"));
  return out;
}

type Group = { section: string[]; els: ParsedElement[] };

const sizeOf = (els: ParsedElement[]) => els.reduce((n, e) => n + estimateTokens(e.text), 0);

function shared(a: string[], b: string[]): string[] {
  let n = 0;
  while (n < Math.min(a.length, b.length) && a[n] === b[n]) n++;
  return a.slice(0, n);
}

const startsWith = (key: string[], prefix: string[]) => prefix.every((p, i) => key[i] === p);

// Port of chunker._merge_small (FR-CHK-13, FR-CHK-14).
function mergeSmall(groups: Group[], floor: number, cap: number): Group[] {
  type G = Group & { size: number; family: string[]; smallRun: boolean };
  const out: G[] = [];
  for (const { section, els } of groups) {
    const size = sizeOf(els);
    const g = out.at(-1);
    if (g) {
      const related =
        startsWith(section, g.family) && section.join("\u0000") !== g.family.join("\u0000");
      const absorbs = g.size < floor || (g.smallRun && size < floor);
      if (related && absorbs && g.size + size <= cap) {
        const common = shared(g.section, section);
        if (common.length) {
          g.section = common;
          g.family = common;
        }
        g.els.push(...els);
        g.size += size;
        g.smallRun = g.smallRun && size < floor;
        continue;
      }
    }
    out.push({
      section,
      els: [...els],
      size,
      family: section.slice(0, -1),
      smallRun: size < floor,
    });
  }
  return out.map(({ section, els }) => ({ section, els }));
}

export function previewChunks(
  doc: ParsedDocument,
  max = CHUNK_TOKENS,
  minSection = CHUNK_MIN_SECTION_TOKENS,
): ChunkGroup[] {
  let groups: Group[] = [];
  for (const el of doc.elements) {
    if (!el.text.trim()) continue;
    const last = groups.at(-1);
    if (last && last.section.join("\u0000") === el.section.join("\u0000")) last.els.push(el);
    else groups.push({ section: el.section, els: [el] });
  }
  if (minSection > 0) groups = mergeSmall(groups, minSection, max);
  return groups.map(({ section, els }) => {
    const chunks: PreviewChunk[] = [];
    let buf: ParsedElement[] = [];
    for (const el of els) {
      const alone = minSection > 0 && estimateTokens(el.text) >= Math.floor(max / 2);
      if (el.kind === "table" || (el.kind === "figure" && alone)) {
        chunks.push(...packText(buf, max));
        buf = [];
        if (el.kind === "table") {
          chunks.push(chunk([{ text: el.text.trim(), page: el.page }], "table"));
        } else chunks.push(...packText([el], max));
      } else buf.push(el);
    }
    chunks.push(...packText(buf, max));
    return { section, chunks };
  });
}

export type IndexedChunk = {
  chunk_index: number;
  text: string;
  section: string[];
  page_start: number | null;
  page_end: number | null;
  kind: "text" | "table";
};

// Backend FR-CHK-16 chunks, grouped by consecutive section like the preview.
export function groupIndexed(chunks: IndexedChunk[]): ChunkGroup[] {
  const groups: ChunkGroup[] = [];
  for (const c of chunks) {
    const chunk: PreviewChunk = {
      kind: c.kind,
      text: c.text,
      tokens: estimateTokens(c.text),
      pageStart: c.page_start,
      pageEnd: c.page_end,
    };
    const last = groups.at(-1);
    if (last && last.section.join("\u0000") === c.section.join("\u0000")) last.chunks.push(chunk);
    else groups.push({ section: c.section, chunks: [chunk] });
  }
  return groups;
}
