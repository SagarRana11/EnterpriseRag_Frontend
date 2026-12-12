// FR-WEBUPLOAD-03: instant feedback only; the backend (FR-ING-07) stays authoritative.
export const ACCEPT = ".pdf,.docx,.pptx,.xlsx,.csv,.html,.md,.txt";
export const MAX_BYTES = 50 * 1024 * 1024;

const ALLOWED = new Set(ACCEPT.split(","));

export function precheck(file: { name: string; size: number }): string | null {
  const dot = file.name.lastIndexOf(".");
  if (dot <= 0) return "Unsupported file type";
  const ext = file.name.slice(dot).toLowerCase();
  if (!ALLOWED.has(ext)) return `Unsupported file type (${ext})`;
  if (file.size > MAX_BYTES) return "File is larger than 50 MB";
  return null;
}
