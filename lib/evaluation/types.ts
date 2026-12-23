// Backend evaluation/schemas.py and evaluation/report.py (spec 017).
export const QUESTION_TYPES = [
  "fact",
  "table",
  "exact_id",
  "paraphrase",
  "confusable",
  "unanswerable",
  "multi_hop",
  "version",
  "ocr",
  "figure",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const TYPE_TEXT: Record<QuestionType, string> = {
  fact: "Fact",
  table: "Table",
  exact_id: "Exact id",
  paraphrase: "Paraphrase",
  confusable: "Easily confused",
  unanswerable: "Unanswerable",
  multi_hop: "Several sources",
  version: "Document version",
  ocr: "Scanned text",
  figure: "Figure",
};
export const typeText = (type: string) => TYPE_TEXT[type as QuestionType] ?? type;

export const METRICS = ["faithfulness", "correctness", "citation_accuracy", "refusal"] as const;
export type Metric = (typeof METRICS)[number];

export const METRIC_TEXT: Record<Metric, string> = {
  faithfulness: "Faithfulness",
  correctness: "Correctness",
  citation_accuracy: "Citation accuracy",
  refusal: "Refusal",
};
export const METRIC_HELP: Record<Metric, string> = {
  faithfulness: "Claims are backed by the cited passages",
  correctness: "Agrees with the expected answer",
  citation_accuracy: "Cites the expected document",
  refusal: "Answers what it can and declines the rest",
};

export interface GoldenSet {
  id: string;
  name: string;
  version: number;
  items: number;
  created_at: string;
}

type Means = Partial<Record<Metric, number | null>>;

export interface Summary {
  items?: number;
  means: Means;
  by_type?: Record<string, Means & { items: number }>;
  errors?: number;
  latency_ms?: { p50: number | null; p95: number | null };
}

export interface Run {
  id: string;
  golden_set_id: string;
  label: string;
  status: "pending" | "running" | "done" | "failed";
  error: string | null;
  summary: Summary | null;
  created_at: string;
  finished_at: string | null;
}

export interface RunListItem extends Run {
  golden_set: string;
  golden_version: number;
}

export interface MetricValue {
  value: number | null;
  reason: string | null;
  error: string | null;
}

export interface Result {
  item_key: string;
  type: string;
  question: string;
  outcome: string | null;
  answer: string | null;
  metrics: Partial<Record<string, MetricValue>>;
}

export interface Report {
  summary: Summary;
  failed_items: { id: string }[];
  gate: {
    passed: boolean;
    reasons: string[];
    deltas: Means | null;
    gated_metrics: string[];
    max_drop: number;
  };
}

export const FAILED_ITEMS_LIMIT = 50; // backend report.py

export interface FeedbackItem {
  message_id: string;
  conversation_id: string;
  updated_at: string | null;
  promoted: boolean;
}
export interface FeedbackDetail extends FeedbackItem {
  question: string;
  answer: string;
}

export interface Evidence {
  doc: string;
  all: string[];
  grade: number;
  row: boolean;
}

export type DraftStatus = "pending" | "approved" | "rejected";

export interface Draft {
  id: string;
  department_id: string | null;
  source: "synthetic" | "feedback";
  type: string;
  question: string;
  answer: string | null;
  evidence: Evidence[];
  status: DraftStatus;
  created_at: string;
}
