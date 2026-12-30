"use client";

import { type FormEvent, useState } from "react";

import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import { type Action, ACTIONS, type EntityInfo, type Label, LABELS } from "@/lib/privacy/types";
import { ACTION_TEXT, LABEL_TEXT, typeName } from "@/lib/privacy/words";

import styles from "./reviews.module.css";

export type NewRequest =
  | { kind: "manual_review"; reason: string }
  | { kind: "exception"; reason: string; entity: string; label: Label; action: Action };

const MIN = 3;
const MAX = 1000;

// What a type may be changed to: never weaker than its lock, and partial only where it exists.
export const allowed = (type: EntityInfo | undefined, action: Action): boolean =>
  (action !== "partial" || type?.partial !== false) &&
  (!type?.locked || ACTIONS.indexOf(action) >= ACTIONS.indexOf(type.locked));

// FR-WEBPII-19: an exception or a manual review, with a reason.
export function RequestDialog({
  start,
  types,
  busy,
  error,
  onSend,
  onClose,
}: {
  // The detection it is about, when one is selected.
  start: { kind: NewRequest["kind"]; entity?: string; label?: Label };
  types: EntityInfo[];
  busy: boolean;
  error: string | null;
  onSend: (request: NewRequest) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState(start.kind);
  const [entity, setEntity] = useState(start.entity ?? types[0]?.entity ?? "");
  const [label, setLabel] = useState<Label>(start.label ?? "employee");
  const [wanted, setWanted] = useState<Action>("keep");
  const [reason, setReason] = useState("");
  const type = types.find((t) => t.entity === entity);
  const action = allowed(type, wanted) ? wanted : (ACTIONS.find((a) => allowed(type, a)) ?? "tag");
  const text = reason.trim();

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (text.length < MIN) return;
    onSend(
      kind === "manual_review"
        ? { kind, reason: text }
        : { kind, reason: text, entity, label, action },
    );
  };

  return (
    <Dialog title="Ask an admin" onClose={onClose}>
      <form className={styles.form} onSubmit={send}>
        <fieldset className={styles.reach}>
          <legend>What do you need?</legend>
          <label>
            <input
              type="radio"
              name="kind"
              checked={kind === "exception"}
              onChange={() => setKind("exception")}
            />
            An exception from the rules, for this document only
          </label>
          <label>
            <input
              type="radio"
              name="kind"
              checked={kind === "manual_review"}
              onChange={() => setKind("manual_review")}
            />
            Someone else to look at this document
          </label>
        </fieldset>
        {kind === "exception" && (
          <>
            <label className={ui.field}>
              Type of personal data
              <select
                className={ui.input}
                value={entity}
                onChange={(e) => setEntity(e.target.value)}
              >
                {types.map((t) => (
                  <option key={t.entity} value={t.entity}>
                    {typeName(t.entity)}
                    {t.locked && " (locked)"}
                  </option>
                ))}
              </select>
            </label>
            <label className={ui.field}>
              Whose data
              <select
                className={ui.input}
                value={label}
                onChange={(e) => setLabel(e.target.value as Label)}
              >
                {LABELS.map((l) => (
                  <option key={l} value={l}>
                    {LABEL_TEXT[l]}
                  </option>
                ))}
              </select>
            </label>
            <label className={ui.field}>
              What should happen
              <select
                className={ui.input}
                value={action}
                onChange={(e) => setWanted(e.target.value as Action)}
              >
                {ACTIONS.map((a) => (
                  <option key={a} value={a} disabled={!allowed(type, a)}>
                    {ACTION_TEXT[a]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className={ui.field}>
          Reason
          <textarea
            className={ui.input}
            rows={3}
            maxLength={MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <span className={ui.muted}>
            Admins read it, and personal data in it is masked. The document waits until an admin
            decides.
          </span>
        </label>
        {error && (
          <p role="alert" className={ui.alert}>
            {error}
          </p>
        )}
        <DialogActions>
          <button type="button" className={ui.ghost} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={ui.button} disabled={busy || text.length < MIN}>
            Send request
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
