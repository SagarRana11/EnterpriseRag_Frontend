import type { Detection } from "./types";

// FR-WEBPII-18: the backend counts code points, JavaScript counts UTF-16 units.
const ASTRAL = /[\ud800-\udbff][\udc00-\udfff]/;

export function toUnits(text: string): (point: number) => number {
  if (!ASTRAL.test(text)) return (point) => Math.min(point, text.length);
  const at: number[] = [];
  let unit = 0;
  for (const char of text) {
    at.push(unit);
    unit += char.length;
  }
  return (point) => at[point] ?? text.length;
}

export function toPoints(text: string, unit: number): number {
  return [...text.slice(0, unit)].length;
}

export type Segment = { text: string; detection?: Detection };

// The text of a part in pieces, each detection a piece of its own.
export function segments(text: string, detections: readonly Detection[]): Segment[] {
  const unit = toUnits(text);
  const out: Segment[] = [];
  let done = 0;
  for (const detection of [...detections].sort((a, b) => a.start - b.start)) {
    const start = Math.max(unit(detection.start), done);
    const end = unit(detection.end);
    if (end <= start) continue; // inside the one before it
    if (start > done) out.push({ text: text.slice(done, start) });
    out.push({ text: text.slice(start, end), detection });
    done = end;
  }
  if (done < text.length) out.push({ text: text.slice(done) });
  return out;
}

// FR-WEBPII-17: what the backend would refuse (privacy/views.py), said before sending.
export function selectionProblem(value: string): string | null {
  if ((value.match(/[\p{L}\p{N}]/gu) ?? []).length < 2)
    return "Select at least two letters or digits.";
  if (value.trim().includes("|") || value.trim().includes("\n\n"))
    return "Select inside one table cell or one paragraph.";
  return null;
}
