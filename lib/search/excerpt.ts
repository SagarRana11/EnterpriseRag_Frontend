import { highlight } from "./highlight";

const LEAD = 120; // how far back an excerpt may reach for the start of a sentence, line or cell

export type Excerpt = { text: string; before: boolean; after: boolean };

// Parsed tables pad every cell to the column width. Display only: the words do not change.
export function compactTables(text: string): string {
  return text.replace(/^[ \t]*\|.*\|[ \t]*$/gm, (row) =>
    row.replace(/[ \t]{2,}/g, " ").replace(/-{4,}/g, "---"),
  );
}

// FR-WEBSEARCH-04: the clamped part of a passage is the one that covers the most query words,
// so the reason it was found is visible. A word counts once, and more when the passage uses it
// rarely. The start of the passage wins a tie.
export function excerpt(text: string, query: string, size: number): Excerpt {
  if (text.length <= size) return { text, before: false, after: false };

  const hits: { at: number; end: number; word: string }[] = [];
  const count = new Map<string, number>();
  let at = 0;
  for (const s of highlight(text, query)) {
    if (s.hit) {
      const word = s.text.toLowerCase();
      hits.push({ at, end: at + s.text.length, word });
      count.set(word, (count.get(word) ?? 0) + 1);
    }
    at += s.text.length;
  }

  const score = (from: number) => {
    const words = new Set(
      hits.filter((h) => h.at >= from && h.end <= from + size).map((h) => h.word),
    );
    return [...words].reduce((sum, w) => sum + 1 / (count.get(w) ?? 1), 0);
  };
  let start = 0;
  let best = score(0);
  for (const h of hits) {
    const from = Math.min(boundary(text, h.at), text.length - size);
    const value = score(from);
    if (value > best + 1e-9) [start, best] = [from, value];
  }
  const end = start + size;
  return { text: text.slice(start, end), before: start > 0, after: end < text.length };
}

function boundary(text: string, at: number): number {
  const from = Math.max(0, at - LEAD);
  const lead = text.slice(from, at);
  const breaks = [...lead.matchAll(/\n+|[.!?]\s+|\|\s*/g)];
  const last = breaks.at(-1);
  if (last) return from + last.index + last[0].length;
  const space = lead.indexOf(" ");
  return from === 0 ? 0 : space >= 0 ? from + space + 1 : at;
}
