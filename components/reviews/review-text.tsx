"use client";

import { type KeyboardEvent, memo, type MouseEvent, useEffect, useRef, useState } from "react";

import ui from "@/components/ui/ui.module.css";
import { segments, selectionProblem, toPoints } from "@/lib/privacy/positions";
import type { Detection, EntityInfo, Part } from "@/lib/privacy/types";
import { typeName } from "@/lib/privacy/words";

import styles from "./reviews.module.css";
import type { Stretch } from "./use-review";

export type View = "original" | "released";
export type Marked = { at: string; start: number; end: number; entity: string };
// Text the person selected; `problem` says why it cannot be marked.
type Picked = { at: string; start: number; end: number; value: string; problem: string | null };

// How a detection looks: replaced, readable, or taken out as no personal data.
const look = (d: Detection) => (d.wrong ? "wrong" : d.replacement === null ? "readable" : "masked");
const says = (d: Detection) =>
  `${typeName(d.entity)}: ${d.value}, ${
    d.wrong
      ? "not personal data"
      : d.replacement === null
        ? "stays readable"
        : `becomes ${d.replacement}`
  }${d.uncertain ? ", uncertain" : ""}`;

const KIND: Record<string, string> = { title: "Title", filename: "File name" };

const OnePart = memo(function OnePart({
  part,
  view,
  selected,
  newPage,
}: {
  part: Part;
  view: View;
  // Only when it is in this part, so the others are not drawn again.
  selected: number | null;
  newPage: boolean;
}) {
  return (
    <div className={styles.part} data-kind={part.kind}>
      {(KIND[part.kind] || (newPage && part.page !== null)) && (
        <span className={styles.partName}>{KIND[part.kind] ?? `Page ${part.page}`}</span>
      )}
      {view === "released" ? (
        <div className={styles.text}>{part.sanitized}</div>
      ) : (
        <div className={styles.text} data-at={part.at} data-offset={part.offset}>
          {segments(part.text, part.detections).map((s, i) =>
            s.detection ? (
              <mark
                key={i}
                role="button"
                tabIndex={0}
                className={styles.found}
                data-detection={s.detection.id}
                data-look={look(s.detection)}
                data-uncertain={s.detection.uncertain}
                aria-pressed={selected === s.detection.id}
                aria-label={says(s.detection)}
              >
                {s.text}
              </mark>
            ) : (
              s.text
            ),
          )}
        </div>
      )}
    </div>
  );
});

function readSelection(root: HTMLElement, parts: Part[]): Picked | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0).cloneRange();
  if (!root.contains(range.startContainer)) return null;
  const element =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  let holder = element?.closest<HTMLElement>("[data-at]");
  if (holder && !holder.contains(range.endContainer)) {
    // A triple click ends at the start of the next block; nothing of that block is selected.
    const beyond = range.cloneRange();
    beyond.setStart(holder, holder.childNodes.length);
    if (beyond.toString().trim()) holder = null;
    else range.setEnd(holder, holder.childNodes.length);
  }
  const value = range.toString();
  const part =
    holder &&
    parts.find((p) => p.at === holder.dataset.at && p.offset === Number(holder.dataset.offset));
  if (!holder || !part)
    return {
      at: "",
      start: 0,
      end: 0,
      value,
      problem: "Select inside one table cell or one paragraph.",
    };
  const before = document.createRange();
  before.selectNodeContents(holder);
  before.setEnd(range.startContainer, range.startOffset);
  const unit = before.toString().length;
  return {
    at: part.at,
    // FR-WEBPII-18: the backend counts from the start of the whole place.
    start: part.offset + toPoints(part.text, unit),
    end: part.offset + toPoints(part.text, unit + value.length),
    value,
    problem: selectionProblem(value),
  };
}

// FR-WEBPII-14: the text part by part. The rest loads as the person goes on.
export function ReviewText({
  text,
  view,
  selected,
  onSelect,
  onMore,
  onEarlier,
  types,
  canMark,
  busy,
  onMark,
}: {
  text: Stretch;
  view: View;
  selected: number | null;
  onSelect: (id: number) => void;
  onMore: () => void;
  onEarlier: () => void;
  types: EntityInfo[];
  canMark: boolean;
  busy: boolean;
  onMark: (mark: Marked) => Promise<boolean>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [entity, setEntity] = useState("PERSON");
  const left = text.total - text.start - text.parts.length;
  const marking = canMark && view === "original";

  useEffect(() => {
    if (!marking) return;
    const read = () => {
      // A collapsed selection is kept: choosing the type takes the focus away from the text.
      const next = root.current && readSelection(root.current, text.parts);
      if (next) setPicked(next);
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [marking, text.parts]);

  const next = useRef(onMore);
  useEffect(() => {
    next.current = onMore;
  });
  useEffect(() => {
    const el = end.current;
    if (!el || !left || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && next.current(),
      { rootMargin: "600px" },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [left, text.parts.length]);

  const choose = (target: EventTarget) => {
    const id = (target as Element).closest<HTMLElement>("[data-detection]")?.dataset.detection;
    if (id !== undefined) onSelect(Number(id));
    return id !== undefined;
  };
  const onClick = (e: MouseEvent) => {
    if (!window.getSelection()?.isCollapsed) return; // the end of a selection, not a click
    setPicked(null);
    choose(e.target);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && choose(e.target)) e.preventDefault();
  };

  return (
    <div className={styles.reader}>
      {text.start > 0 && (
        <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={onEarlier}>
          Show the text before this
        </button>
      )}
      <div ref={root} onClick={onClick} onKeyDown={onKeyDown}>
        {text.parts.map((p, i) => (
          <OnePart
            key={`${p.at}-${p.offset}`}
            part={p}
            view={view}
            selected={p.detections.some((d) => d.id === selected) ? selected : null}
            newPage={p.page !== (text.parts[i - 1]?.page ?? null)}
          />
        ))}
      </div>
      <div ref={end}>
        {left > 0 ? (
          <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={onMore}>
            Show more text
          </button>
        ) : (
          <p className={ui.muted}>End of the document.</p>
        )}
      </div>
      {marking && picked && (
        <div className={styles.marking} role="region" aria-label="Mark selected text">
          <p>
            <strong>“{picked.value.trim().slice(0, 80)}”</strong>
            {picked.problem ? (
              <span role="alert" className={styles.why}>
                {picked.problem}
              </span>
            ) : (
              <span className={ui.muted}>Masks every equal place in this document.</span>
            )}
          </p>
          {!picked.problem && (
            <select
              className={ui.input}
              aria-label="Type of personal data"
              value={entity}
              onChange={(e) => setEntity(e.target.value)}
            >
              {types.map((t) => (
                <option key={t.entity} value={t.entity}>
                  {typeName(t.entity)}
                </option>
              ))}
            </select>
          )}
          {!picked.problem && (
            <button
              type="button"
              className={ui.button}
              disabled={busy}
              onClick={() => {
                const { at, start, end: to } = picked;
                void onMark({ at, start, end: to, entity }).then((ok) => ok && setPicked(null));
              }}
            >
              Mark as personal data
            </button>
          )}
          <button type="button" className={ui.ghost} onClick={() => setPicked(null)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
