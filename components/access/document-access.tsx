"use client";

import { useState } from "react";

import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { canManageDocument } from "@/lib/access/ability";
import type { AccessTags, Classification } from "@/lib/access/tags";
import { tagsReady } from "@/lib/access/tags";

import { useAccess } from "./access-provider";
import { AccessTagsPicker } from "./access-tags-picker";
import styles from "./access.module.css";

interface Props {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  documentId: string;
  title: string;
  departmentIds: string[];
  classification: Classification;
  onSaved: () => void;
}

// FR-WEBACC-07: a document's departments and classification, editable by its managers.
export function DocumentAccess(props: Props) {
  const { authFetch, documentId, title, departmentIds, classification, onSaved } = props;
  const { me, ability } = useAccess();
  const [editing, setEditing] = useState(false);
  const [tags, setTags] = useState<AccessTags>({ departmentIds, classification });
  const [state, setState] = useState<"idle" | "saving" | "retry" | "error">("idle");
  const names = Object.fromEntries((me?.departments ?? []).map((d) => [d.id, d.name]));
  const label = departmentIds.map((d) => names[d] ?? "restricted department").join(", ");

  const save = async () => {
    setState("saving");
    const resp = await authFetch(`/api/documents/${documentId}/access`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        department_ids: tags.departmentIds,
        classification: tags.classification,
      }),
    });
    // Backend 503: access saved but the search index was not queued; send the same change again.
    if (resp.status === 503) return setState("retry");
    if (!resp.ok) return setState("error");
    setState("idle");
    setEditing(false);
    onSaved();
  };

  return (
    <span className={styles.access}>
      <span className={styles.accessText}>
        {classification === "confidential" && <Icon name="lock" size={14} />}
        <span>
          {label || "—"} · {classification}
        </span>
      </span>
      {canManageDocument(me, ability, departmentIds) && (
        <button
          type="button"
          className={`${ui.ghost} ${ui.small}`}
          aria-label={`Edit access of ${title}`}
          onClick={() => {
            setTags({ departmentIds, classification });
            setState("idle");
            setEditing(true);
          }}
        >
          Edit
        </button>
      )}
      {editing && (
        <Dialog title={`Who can read ${title}`} onClose={() => setEditing(false)}>
          <AccessTagsPicker authFetch={authFetch} value={tags} onChange={setTags} />
          {state === "retry" && (
            <p role="alert" className={ui.notice}>
              Saved, but search is not updated yet. Save again to retry.
            </p>
          )}
          {state === "error" && (
            <p role="alert" className={ui.alert}>
              Could not change access.
            </p>
          )}
          <DialogActions>
            <button type="button" className={ui.ghost} onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={ui.button}
              disabled={state === "saving" || !tagsReady(tags)}
              onClick={() => void save()}
            >
              {state === "retry" ? "Save again" : "Save"}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </span>
  );
}
