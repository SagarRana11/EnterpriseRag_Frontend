"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import {
  type Correction,
  type Detection,
  type EntityInfo,
  type Label,
  LABELS,
} from "@/lib/privacy/types";
import { ACTION_TEXT, LABEL_TEXT, LEVEL_TEXT, typeName } from "@/lib/privacy/words";

import { outcome } from "./group-list";
import styles from "./reviews.module.css";

export type Target = { group: number } | { detection: number } | { unit: string };
export type Change = { wrong: true } | { label: Label };
type Reach = "group" | "one" | "column";

// FR-WEBPII-14, FR-WEBPII-16: one detection, why it is treated like this, and what can be changed.
export function FindingCard({
  detection: d,
  count,
  type,
  correction,
  mine,
  by,
  canEdit,
  busy,
  onCorrect,
  onUndo,
  onException,
  onClose,
}: {
  detection: Detection;
  // Places of its group; undefined when the group is not in the loaded list.
  count: number | undefined;
  type: EntityInfo | undefined;
  correction: Correction | undefined;
  mine: boolean;
  by: string | undefined;
  canEdit: boolean;
  busy: boolean;
  onCorrect: (target: Target, change: Change) => void;
  onUndo: (id: string) => void;
  onException: () => void;
  onClose: () => void;
}) {
  const [reach, setReach] = useState<Reach>("group");
  const [label, setLabel] = useState<Label | "">("");
  const target: Target =
    reach === "column" && d.unit
      ? { unit: d.unit }
      : reach === "one"
        ? { detection: d.id }
        : { group: d.group };
  const reaches: [Reach, string][] = [
    ["group", count === undefined ? "Every equal place" : `All ${count} equal places`],
    ["one", "Only this place"],
  ];
  if (d.unit) reaches.push(["column", "The whole table column"]);
  const several = count !== 1 || d.unit !== null;

  return (
    <section className={`${ui.panel} ${styles.card}`} aria-label="Selected detection">
      <div className={styles.cardHead}>
        <strong className={styles.value}>{d.value}</strong>
        <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <dl className={styles.facts}>
        <dt>After approval</dt>
        <dd>{outcome(d)}</dd>
        <dt>Type</dt>
        <dd>
          {typeName(d.entity)}
          {type?.locked && <span className={ui.muted}>Locked by the platform</span>}
        </dd>
        {!d.marked && (
          <>
            <dt>Whose data</dt>
            <dd>
              {LABEL_TEXT[d.label]}
              <span className={ui.muted}>
                {d.reason === "corrected"
                  ? "Set by a person"
                  : `${Math.round(d.confidence * 100)}% sure${d.reason && `: ${d.reason}`}`}
              </span>
            </dd>
          </>
        )}
        <dt>Decided by</dt>
        <dd>
          {LEVEL_TEXT[d.level]}
          <span className={ui.muted}>{ACTION_TEXT[d.action]}</span>
        </dd>
      </dl>
      {d.uncertain && (
        <p className={ui.notice}>
          It is not certain whose data this is, so the strictest treatment applies. For a milder
          rule or an exception, first set whose data it is. An admin confirms it.
        </p>
      )}
      {correction && (
        <div className={styles.changed}>
          <p>
            {correction.kind === "mark"
              ? "Marked"
              : correction.kind === "wrong"
                ? "Taken out as no personal data"
                : `Set to ${LABEL_TEXT[correction.label ?? "unknown"].toLowerCase()}`}{" "}
            by {mine ? "you" : (by ?? "someone else")}
            {correction.pending && ". An admin has to agree first"}.
          </p>
          {canEdit && mine && (
            <button
              type="button"
              className={`${ui.secondary} ${ui.small}`}
              disabled={busy}
              onClick={() => onUndo(correction.id)}
            >
              Take back
            </button>
          )}
        </div>
      )}
      {canEdit && !d.marked && (
        <div className={styles.correct}>
          {several && (
            <fieldset className={styles.reach}>
              <legend>Change</legend>
              {reaches.map(([key, text]) => (
                <label key={key}>
                  <input
                    type="radio"
                    name="reach"
                    checked={reach === key}
                    onChange={() => setReach(key)}
                  />
                  {text}
                </label>
              ))}
            </fieldset>
          )}
          <label className={ui.field}>
            Whose data is it?
            <span className={styles.inline}>
              <select
                className={ui.input}
                value={label}
                onChange={(e) => setLabel(e.target.value as Label)}
              >
                <option value="" disabled>
                  Choose
                </option>
                {LABELS.map((l) => (
                  <option key={l} value={l}>
                    {LABEL_TEXT[l]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={ui.secondary}
                disabled={busy || !label}
                onClick={() => label && onCorrect(target, { label })}
              >
                Change
              </button>
            </span>
          </label>
          <div className={styles.buttons}>
            {!d.wrong && (
              <button
                type="button"
                className={`${ui.secondary} ${ui.small}`}
                disabled={busy}
                onClick={() => onCorrect(target, { wrong: true })}
              >
                Not personal data
              </button>
            )}
            <button
              type="button"
              className={`${ui.ghost} ${ui.small}`}
              disabled={busy}
              onClick={onException}
            >
              Ask for an exception
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
