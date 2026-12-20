"use client";

import { useState } from "react";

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

  if (!editing) {
    return (
      <span className={styles.access}>
        <span>
          {label || "—"} · {classification}
        </span>
        {canManageDocument(me, ability, departmentIds) && (
          <button
            type="button"
            className={styles.edit}
            aria-label={`Edit access of ${title}`}
            onClick={() => {
              setTags({ departmentIds, classification });
              setEditing(true);
            }}
          >
            Edit
          </button>
        )}
      </span>
    );
  }

  return (
    <div className={styles.editor} aria-label={`Access of ${title}`}>
      <AccessTagsPicker authFetch={authFetch} value={tags} onChange={setTags} />
      {state === "retry" && (
        <p role="alert">Saved, but search is not updated yet. Save again to retry.</p>
      )}
      {state === "error" && <p role="alert">Could not change access.</p>}
      <span className={styles.access}>
        <button
          type="button"
          disabled={state === "saving" || !tagsReady(tags)}
          onClick={() => void save()}
        >
          {state === "retry" ? "Save again" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}
