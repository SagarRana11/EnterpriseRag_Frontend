import styles from "./ui.module.css";

type Kind = { label: string; tone: string };

const KINDS: [RegExp, Kind][] = [
  [/pdf/, { label: "PDF", tone: "red" }],
  [/spreadsheet|excel|xlsx?$|csv/, { label: "XLS", tone: "green" }],
  [/presentation|powerpoint|pptx?$/, { label: "PPT", tone: "orange" }],
  [/html?$/, { label: "WEB", tone: "violet" }],
  [/image\/|png$|jpe?g$/, { label: "IMG", tone: "violet" }],
  [/word|document|docx?$/, { label: "DOC", tone: "blue" }],
];

// File type at a glance, from a MIME type or a file name. Decorative: the name is always beside it.
export function FileGlyph({ type }: { type: string }) {
  const value = type.toLowerCase();
  const kind = KINDS.find(([re]) => re.test(value))?.[1] ?? { label: "TXT", tone: "grey" };
  return (
    <span
      className={styles.glyph}
      data-label={kind.label}
      data-tone={kind.tone}
      aria-hidden="true"
    />
  );
}
