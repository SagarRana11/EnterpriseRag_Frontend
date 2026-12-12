// RAG_PROJ spec 005 `SearchResult` (FR-RET-07/08).
export type Citation = {
  document_id: string;
  title: string;
  filename: string;
  version: number;
  section: string[];
  page_start: number | null;
  page_end: number | null;
  timestamp_start: number | null;
  timestamp_end: number | null;
};

export type Hit = {
  text: string;
  citation: Citation;
  scores: { rrf: number; rerank: number | null; mmr_rank: number | null };
};

export type SearchResult = { hits: Hit[]; degraded: string[] };
