"use client";

import ui from "@/components/ui/ui.module.css";
import {
  type Action,
  ACTIONS,
  type EntityInfo,
  type Group,
  type Label,
  LABELS,
} from "@/lib/privacy/types";
import { ACTION_TEXT, LABEL_TEXT, typeName } from "@/lib/privacy/words";

import styles from "./reviews.module.css";
import { type Filter, type Found, NO_FILTER } from "./use-review";

export const outcome = (f: { wrong: boolean; replacement: string | null }) =>
  f.wrong ? "Not personal data" : (f.replacement ?? "Stays readable");

// FR-WEBPII-15: equal values of one type and label are one entry; uncertain ones come first.
export function GroupList({
  found,
  total,
  types,
  filter,
  onFilter,
  selected,
  onChoose,
  onMore,
}: {
  found: Found;
  // All detections of the review, without the filter.
  total: number;
  types: EntityInfo[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
  selected: number | null;
  onChoose: (group: Group) => void;
  onMore: () => void;
}) {
  const filtered = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);
  const left = found.total - found.groups.length;
  return (
    <section aria-labelledby="found-title" className={styles.side}>
      <div className={ui.sectionHead}>
        <h2 id="found-title">
          Found<span className={ui.count}>{found.total}</span>
        </h2>
      </div>
      <div className={styles.filters}>
        <select
          className={ui.input}
          aria-label="Filter by type"
          value={filter.entity}
          onChange={(e) => onFilter({ ...filter, entity: e.target.value })}
        >
          <option value="">Every type</option>
          {types.map((t) => (
            <option key={t.entity} value={t.entity}>
              {typeName(t.entity)}
            </option>
          ))}
        </select>
        <select
          className={ui.input}
          aria-label="Filter by whose data it is"
          value={filter.label}
          onChange={(e) => onFilter({ ...filter, label: e.target.value as Label | "" })}
        >
          <option value="">Everyone</option>
          {LABELS.map((l) => (
            <option key={l} value={l}>
              {LABEL_TEXT[l]}
            </option>
          ))}
        </select>
        <select
          className={ui.input}
          aria-label="Filter by what happens"
          value={filter.action}
          onChange={(e) => onFilter({ ...filter, action: e.target.value as Action | "" })}
        >
          <option value="">Every treatment</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {ACTION_TEXT[a]}
            </option>
          ))}
        </select>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={filter.uncertain}
            onChange={(e) => onFilter({ ...filter, uncertain: e.target.checked })}
          />
          Uncertain only
        </label>
      </div>
      {found.total === 0 && (
        <p className={ui.muted}>
          {filtered && total > 0
            ? "Nothing matches these filters."
            : // BR-WEBPII-02
              "No personal data was found. The check can miss some, so read the text before you approve it."}
        </p>
      )}
      <ul className={styles.groups}>
        {found.groups.map((g) => (
          <li key={g.group}>
            <button
              type="button"
              className={styles.group}
              aria-current={g.group === selected ? "true" : undefined}
              onClick={() => onChoose(g)}
            >
              <span className={styles.value}>{g.value}</span>
              <span className={styles.becomes}>{outcome(g)}</span>
              <span className={styles.groupMeta}>
                {typeName(g.entity)}
                {!g.marked && `, ${LABEL_TEXT[g.label].toLowerCase()}`}
                {g.count > 1 && `, ${g.count} places`}
              </span>
              {g.uncertain && (
                <span className={ui.status} data-tone="warn">
                  Uncertain
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {left > 0 && (
        <button type="button" className={`${ui.secondary} ${ui.small}`} onClick={onMore}>
          Show {Math.min(left, 50)} more
        </button>
      )}
    </section>
  );
}
