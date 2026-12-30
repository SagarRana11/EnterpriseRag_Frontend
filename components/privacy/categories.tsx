"use client";

import { type FormEvent, useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { LoadState, NoticeLine } from "@/components/evaluation/parts";
import { detail, type Notice, type useLoad } from "@/components/evaluation/use-load";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import ui from "@/components/ui/ui.module.css";
import type { Category } from "@/lib/privacy/types";

import styles from "./privacy.module.css";

const MIN = 2;
const MAX = 60;

// FR-WEBPII-28
export function Categories({ list }: { list: ReturnType<typeof useLoad<Category[]>> }) {
  const { authFetch } = useSession();
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<Category | null>(null);
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Says what went wrong, or null.
  const send = async (method: string, path: string, body: object): Promise<string | null> => {
    setBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch(`/api/privacy/categories${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        list.reload();
        return null;
      }
      return detail(resp, "That name cannot be used. Leave out < and >.");
    } catch {
      return "Could not reach the server. Try again.";
    } finally {
      setBusy(false);
    }
  };
  const say = (error: string | null, done: string) =>
    setNotice(error ? { kind: "error", text: error } : { kind: "ok", text: done });

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const error = await send("POST", "", { name: name.trim() });
    say(error, `${name.trim()} added. It has no rules yet, so the organisation's rules apply.`);
    if (!error) setName("");
  };
  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renaming) return;
    const error = await send("PATCH", `/${renaming.id}`, { name: next.trim() });
    setProblem(error);
    if (error) return;
    say(null, `${renaming.name} is now ${next.trim()}.`);
    setRenaming(null);
  };

  return (
    <section aria-label="Categories" className={styles.reading}>
      <p className={ui.muted}>
        Whoever adds a document chooses its category. Rules of a category go before those of the
        organisation and the platform.
      </p>
      <form className={styles.row} onSubmit={(e) => void add(e)}>
        <label className={ui.field}>
          New category
          <input
            className={ui.input}
            value={name}
            maxLength={MAX}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className={ui.button} disabled={busy || name.trim().length < MIN}>
          Add category
        </button>
      </form>
      <NoticeLine notice={notice} />
      <LoadState
        loaded={!!list.data}
        failed={list.failed}
        what="the categories"
        onRetry={list.reload}
      />
      <ul className={styles.items}>
        {list.data?.map((c) => (
          <li key={c.id} aria-label={c.name}>
            <span className={styles.itemName}>
              <strong>{c.name}</strong>
              {c.general && (
                <span className={ui.muted}>
                  Has no rules of its own and always stays, for documents that fit nowhere else.
                </span>
              )}
            </span>
            {!c.enabled && (
              <span className={ui.status}>Off, cannot be chosen for new documents</span>
            )}
            {!c.general && (
              <span className={styles.buttons}>
                <button
                  type="button"
                  className={`${ui.ghost} ${ui.small}`}
                  disabled={busy}
                  onClick={() => {
                    setNext(c.name);
                    setProblem(null);
                    setRenaming(c);
                  }}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className={`${ui.ghost} ${ui.small}`}
                  disabled={busy}
                  onClick={() =>
                    void send("PATCH", `/${c.id}`, { enabled: !c.enabled }).then((error) =>
                      say(
                        error,
                        c.enabled
                          ? `${c.name} is off. Documents in it keep it and its rules.`
                          : `${c.name} can be chosen again.`,
                      ),
                    )
                  }
                >
                  {c.enabled ? "Turn off" : "Turn on"}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {renaming && (
        <Dialog title={`Rename ${renaming.name}`} onClose={() => !busy && setRenaming(null)}>
          <form className={styles.stack} onSubmit={(e) => void rename(e)}>
            <label className={ui.field}>
              Name
              <input
                className={ui.input}
                value={next}
                maxLength={MAX}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            {problem && (
              <p role="alert" className={ui.alert}>
                {problem}
              </p>
            )}
            <DialogActions>
              <button
                type="button"
                className={ui.ghost}
                disabled={busy}
                onClick={() => setRenaming(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={ui.button}
                disabled={busy || next.trim().length < MIN || next.trim() === renaming.name}
              >
                Rename category
              </button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </section>
  );
}
