import type { Draft, Evidence } from "./types";

// What the review form holds; `phrases` is one required phrase per line.
export interface DraftForm {
  type: string;
  question: string;
  answer: string;
  evidence: { doc: string; phrases: string; grade: number; row: boolean }[];
}

export function toForm(draft: Draft): DraftForm {
  return {
    type: draft.type,
    question: draft.question,
    answer: draft.answer ?? "",
    evidence: draft.evidence.map((e) => ({
      doc: e.doc,
      phrases: e.all.join("\n"),
      grade: e.grade,
      row: e.row,
    })),
  };
}

const UNANSWERABLE = "unanswerable";

// FR-WEBEVAL-11: the rule the backend applies on approval (evaluation/service.py item_problem).
export function draftProblem(form: DraftForm): string | null {
  if (!form.question.trim()) return "Enter a question.";
  if (form.type === UNANSWERABLE) return null;
  if (!form.answer.trim()) return "Enter the expected answer.";
  if (!form.evidence.length) return "Add the document that holds the answer.";
  if (form.evidence.some((e) => !e.doc.trim())) return "Name every evidence document.";
  return null;
}

export interface DraftEdit {
  type: string;
  question: string;
  answer: string | null;
  evidence: Evidence[];
}

// An unanswerable question is sent with no answer and no evidence.
export function toEdit(form: DraftForm): DraftEdit {
  const none = form.type === UNANSWERABLE;
  return {
    type: form.type,
    question: form.question.trim(),
    answer: none ? null : form.answer.trim(),
    evidence: none
      ? []
      : form.evidence.map((e) => ({
          doc: e.doc.trim(),
          all: e.phrases
            .split("\n")
            .map((p) => p.trim())
            .filter(Boolean),
          grade: e.grade,
          row: e.row,
        })),
  };
}
