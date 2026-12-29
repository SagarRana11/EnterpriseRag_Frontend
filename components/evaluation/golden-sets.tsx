"use client";

import { type FormEvent, useRef, useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import ui from "@/components/ui/ui.module.css";
import type { GoldenSet } from "@/lib/evaluation/types";

import styles from "./evaluation.module.css";
import { LoadState, NoticeLine } from "./parts";
import { detail, type Notice, useLoad, when } from "./use-load";

const questions = (n: number) => `${n} question${n === 1 ? "" : "s"}`;

// FR-WEBEVAL-03: golden sets by name, and the JSONL import that adds a version.
export function GoldenSets() {
  const { authFetch } = useSession();
  const sets = useLoad<GoldenSet[]>("/api/admin/eval/golden-sets");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const byName = new Map<string, GoldenSet[]>();
  for (const s of sets.data ?? []) byName.set(s.name, [s, ...(byName.get(s.name) ?? [])]);
  const current = byName.get(name.trim())?.[0];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const chosen = file.current?.files?.[0];
    if (!name.trim() || !chosen)
      return setNotice({ kind: "error", text: "Enter a name and choose a file." });
    const body = new FormData();
    body.append("name", name.trim());
    body.append("file", chosen);
    setBusy(true);
    try {
      const resp = await authFetch("/api/admin/eval/golden-sets", { method: "POST", body });
      if (!resp.ok) {
        const text = await detail(resp, "Could not import the file. Check it and try again.");
        return setNotice({ kind: "error", text });
      }
      const made = (await resp.json()) as GoldenSet;
      setNotice({
        kind: "ok",
        text: `${made.name} version ${made.version} imported with ${questions(made.items)}.`,
      });
      setName("");
      if (file.current) file.current.value = "";
      sets.reload();
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.columns}>
      <section aria-labelledby="sets-title" className={styles.stack}>
        <div className={ui.sectionHead}>
          <h2 id="sets-title">
            Question sets<span className={ui.count}>{sets.data ? byName.size : ""}</span>
          </h2>
        </div>
        <LoadState
          loaded={!!sets.data}
          failed={sets.failed}
          what="question sets"
          onRetry={sets.reload}
        />
        {sets.data?.length === 0 && (
          <p className={ui.empty}>
            <strong>No question sets yet</strong>
            Import a file of questions with known answers to start.
          </p>
        )}
        <ul className={styles.list}>
          {[...byName].map(([setName, versions]) => (
            <li key={setName} className={styles.row}>
              <div className={styles.rowText}>
                <strong>{setName}</strong>
                {versions.map((v) => (
                  <span key={v.id} className={ui.muted}>
                    Version {v.version}, {questions(v.items)}, added {when(v.created_at)}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <form
        className={styles.stack}
        aria-labelledby="import-title"
        onSubmit={(e) => void submit(e)}
      >
        <div className={ui.sectionHead}>
          <h2 id="import-title">Import questions</h2>
        </div>
        <NoticeLine notice={notice} />
        <label className={ui.field}>
          Set name
          <input
            className={ui.input}
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className={ui.field}>
          JSONL file, up to 5 MB
          <input ref={file} type="file" accept=".jsonl,.ndjson" className={ui.input} />
        </label>
        <p className={ui.muted}>
          {current
            ? `Adds version ${current.version + 1}. Earlier versions stay as they are.`
            : "One question per line, with id, type, question, answer and evidence."}
        </p>
        <button type="submit" className={ui.button} disabled={busy}>
          {busy ? "Importing…" : "Import questions"}
        </button>
      </form>
    </div>
  );
}
