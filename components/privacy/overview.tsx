"use client";

import { useAccess } from "@/components/access/access-provider";
import { LoadState } from "@/components/evaluation/parts";
import { useLoad } from "@/components/evaluation/use-load";
import ui from "@/components/ui/ui.module.css";
import { departmentNames } from "@/lib/access/department-view";
import type { Category, Overview } from "@/lib/privacy/types";
import { typeName } from "@/lib/privacy/words";

import styles from "./privacy.module.css";

const number = (n: number) => n.toLocaleString();
const percent = (part: number) =>
  part.toLocaleString([], { style: "percent", maximumFractionDigits: 1 });

function Counts({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <table className={styles.table}>
      <caption>{title}</caption>
      <tbody>
        {rows
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{number(count)}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

// FR-WEBPII-29
export function OverviewPanel({ categories }: { categories: Category[] }) {
  const { me } = useAccess();
  const { data, failed, reload } = useLoad<Overview>("/api/privacy/overview");
  const name = (id: string) => categories.find((c) => c.id === id)?.name ?? "Unknown category";

  return (
    <section aria-label="Overview" className={styles.stack}>
      <LoadState loaded={!!data} failed={failed} what="the overview" onRetry={reload} />
      {data && (
        <>
          <dl className={styles.tiles}>
            {(
              [
                ["Waiting for a review", number(data.waiting), ""],
                ["Overdue", number(data.overdue), data.overdue ? "bad" : ""],
                ["Indexed under older rules", number(data.outdated), data.outdated ? "warn" : ""],
                ["Detections", number(data.detections), ""],
                ["Taken out as wrong", percent(data.wrong_share), ""],
                ["Marked because it was missed", number(data.missed_marks), ""],
              ] as const
            ).map(([label, value, tone]) => (
              <div key={label} data-tone={tone}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {data.detections === 0 ? (
            <p className={ui.empty}>
              <strong>No personal data found so far</strong>
              Numbers show here once a review found some.
            </p>
          ) : (
            <div className={styles.grid}>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <caption>By type</caption>
                  <thead>
                    <tr>
                      <th scope="col">Type</th>
                      <th scope="col">Found</th>
                      <th scope="col">Wrong</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.by_type]
                      .sort((a, b) => b.count - a.count)
                      .map((t) => (
                        <tr key={t.entity}>
                          <th scope="row">{typeName(t.entity)}</th>
                          <td>{number(t.count)}</td>
                          <td>{number(t.wrong)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.stack}>
                <Counts
                  title="By category"
                  rows={Object.entries(data.by_category).map(([id, n]) => [name(id), n])}
                />
                <Counts
                  title="By department"
                  rows={Object.entries(data.by_department).map(([id, n]) => [
                    departmentNames(me, [id]),
                    n,
                  ])}
                />
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
