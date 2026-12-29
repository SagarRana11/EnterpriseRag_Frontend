"use client";

import { type ReactNode, useState } from "react";

import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import type { MyDepartment } from "@/lib/access/ability";

import styles from "./department-view.module.css";

const documentCount = (n: number) => (n === 1 ? "1 document" : `${n} documents`);

function Mark({ department }: { department: MyDepartment | null }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      {department ? department.name[0]?.toUpperCase() : <Icon name="departments" size={16} />}
    </span>
  );
}

// Pick a department on the left; everything on the right belongs to it (FR-WEBDEPT-01).
export function DepartmentView({
  departments,
  selected,
  onSelect,
  counts,
  total,
  description,
  action,
  folded = false,
  children,
}: {
  departments: MyDepartment[];
  selected: MyDepartment | null;
  onSelect: (id: string | null) => void;
  // Documents per department id; undefined until they are loaded.
  counts?: ReadonlyMap<string, number>;
  total?: number;
  description: ReactNode;
  action?: ReactNode;
  // One document is open and needs the width: the list folds to initials and the content brings
  // its own heading (FR-WEBDOCS-05).
  folded?: boolean;
  children: ReactNode;
}) {
  const [named, setNamed] = useState(false);
  const strip = folded && !named;
  const row = (department: MyDepartment | null, count: number | undefined) => {
    const name = department?.name ?? "All departments";
    return (
      <li key={department?.id ?? "all"}>
        <button
          type="button"
          className={styles.item}
          aria-label={count === undefined ? name : `${name} ${documentCount(count)}`}
          title={strip ? name : undefined}
          aria-current={selected?.id === department?.id ? "true" : undefined}
          onClick={() => onSelect(department?.id ?? null)}
        >
          <Mark department={department} />
          <span className={styles.name}>{name}</span>
          {count !== undefined && <span className={styles.count}>{count}</span>}
        </button>
      </li>
    );
  };
  const shown = selected ? counts && (counts.get(selected.id) ?? 0) : total;
  return (
    <div className={styles.layout} data-folded={folded} data-strip={strip}>
      <nav className={styles.rail} aria-label="Departments">
        {folded && (
          <button
            type="button"
            className={ui.iconButton}
            aria-label={named ? "Fold the department list" : "Show department names"}
            aria-expanded={named}
            onClick={() => setNamed(!named)}
          >
            <Icon name="menu" />
          </button>
        )}
        <ul>
          {row(null, total)}
          {departments.map((d) => row(d, counts && (counts.get(d.id) ?? 0)))}
        </ul>
      </nav>
      <div className={styles.content}>
        {!folded && (
          <header className={styles.head}>
            <div className={styles.title}>
              <h2>
                {selected?.name ?? "All departments"}
                {shown !== undefined && (
                  <span className={styles.total}>{documentCount(shown)}</span>
                )}
              </h2>
              <p>{description}</p>
            </div>
            {action}
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
