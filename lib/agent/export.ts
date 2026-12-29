import type { Flow } from "./flow";

export type ExportTurn = { question: string; flow: Flow };

const NOTES: Record<string, string> = {
  partial: "Partly answered from the documents.",
  conflicting: "The documents disagree on this.",
};

// FR-WEBCON-06: questions and answers only. Passages stay out, because the file leaves the app
// and its access rules (backend BR-AGL-04, D-0101).
export function toMarkdown(turns: ExportTurn[], at: Date = new Date()): string {
  const parts = [
    "# Conversation",
    `Exported ${at.toISOString().slice(0, 16).replace("T", " ")} UTC`,
  ];
  for (const { question, flow } of turns) {
    parts.push(`## ${question.replace(/\s+/g, " ").trim()}`);
    parts.push(flow.answerText.trim() || flow.error || "No answer was returned.");
    if (!flow.finished && flow.answerText) parts.push("_This answer was interrupted._");
    const note = flow.outcome ? NOTES[flow.outcome] : undefined;
    if (note) parts.push(`_${note}_`);
  }
  return `${parts.join("\n\n")}\n`;
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Released after the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
