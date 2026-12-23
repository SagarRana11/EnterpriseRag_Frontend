export type Segment = { text: string; hit: boolean };

const STOP = new Set(
  "the and for are was were with that this from what which when where who how why does did can could should would has have had not you your our their its about into many much get".split(
    " ",
  ),
);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Marks the query's own words in a passage. Display only: it says nothing about ranking.
export function highlight(text: string, query: string): Segment[] {
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(
    (w) => w.length > 2 && !STOP.has(w),
  );
  if (!words.length) return [{ text, hit: false }];
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(${words
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  // split() with one capture group puts matches at odd positions.
  return text
    .split(pattern)
    .map((part, i) => ({ text: part, hit: i % 2 === 1 }))
    .filter((s) => s.text);
}
