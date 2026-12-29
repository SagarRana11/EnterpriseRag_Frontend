"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { departmentNames } from "@/lib/access/department-view";
import { type AccessTags, READERS } from "@/lib/access/tags";

import styles from "./access.module.css";
import { useAccess } from "./access-provider";
import { AccessTagsPicker } from "./access-tags-picker";

// FR-WEBDEPT-02: where new files go. Inside a department that is already decided, so it is one
// line that can be changed; with all departments open the person has to choose.
export function Destination({
  authFetch,
  value,
  onChange,
  chosen,
}: {
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  value: AccessTags;
  onChange: (tags: AccessTags) => void;
  // The open department decides the destination.
  chosen: boolean;
}) {
  const { me } = useAccess();
  const [editing, setEditing] = useState(false);
  if (!chosen || editing) {
    return (
      <AccessTagsPicker
        authFetch={authFetch}
        value={value}
        onChange={onChange}
        legend="Add to which departments?"
      />
    );
  }
  const names = departmentNames(me, value.departmentIds);
  const readers = READERS[value.classification];
  return (
    <div className={styles.destination}>
      <Icon name={value.classification === "confidential" ? "lock" : "departments"} />
      <p>
        <strong>
          Goes to {names}, {value.classification}
        </strong>
        <span className={ui.muted}>
          {value.departmentIds.length === 1 ? readers.replace("these departments", names) : readers}
        </span>
      </p>
      <button
        type="button"
        className={`${ui.ghost} ${ui.small}`}
        aria-label="Change departments and classification"
        onClick={() => setEditing(true)}
      >
        Change
      </button>
    </div>
  );
}
