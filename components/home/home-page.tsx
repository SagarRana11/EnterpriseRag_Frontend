"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAccess } from "@/components/access/access-provider";
import { useSession } from "@/components/auth/session-provider";
import { HealthStatus } from "@/components/health-status";
import { Composer } from "@/components/ui/composer";
import { FileGlyph } from "@/components/ui/file-glyph";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import { canUploadAnywhere, isSuperAdmin } from "@/lib/access/ability";
import { ago, type DocumentRow, documentTone, type Tone } from "@/lib/documents";
import { handOff, type Target } from "@/lib/ui/handoff";

import styles from "./home.module.css";

const RECENT = 5;
const MODES: { key: Target; label: string; href: string; hint: string }[] = [
  {
    key: "ask",
    label: "Ask",
    href: "/orchestration",
    hint: "Ask a question and get an answer from your documents",
  },
  { key: "search", label: "Search", href: "/search", hint: "Find the passages that mention…" },
];

type Documents = DocumentRow[] | "loading" | "error";

export function HomePage() {
  const { status, me, ability } = useAccess();
  const canAsk = isSuperAdmin(me);
  const canFile = canUploadAnywhere(me, ability);
  return (
    <div className={styles.page}>
      {status === "error" && (
        <p className={ui.alert} role="alert">
          Could not load your permissions. Reload the page to try again.
        </p>
      )}
      {canAsk && <Start />}
      {canFile && <Knowledge canConnect={canAsk} />}
      {status === "ready" && !canFile && (
        <section className={ui.empty}>
          <strong>Your account is ready</strong>
          Nothing is shared with you to manage yet. Ask a department admin for a role.
        </section>
      )}
      <HealthStatus />
    </div>
  );
}

// One box for both ways in; the choice decides which page runs the text.
function Start() {
  const router = useRouter();
  const [mode, setMode] = useState<Target>("ask");
  const [text, setText] = useState("");
  const current = MODES.find((m) => m.key === mode)!;
  return (
    <section className={styles.start} aria-labelledby="start-title">
      <h2 id="start-title">What do you need to know?</h2>
      <Composer
        label="Question or search"
        value={text}
        onChange={setText}
        placeholder={current.hint}
        submitLabel={current.label}
        submitDisabled={!text.trim()}
        maxLength={2000}
        autoFocus
        onSubmit={() => {
          if (!text.trim()) return;
          handOff(mode, text);
          router.push(current.href);
        }}
      >
        <div className={styles.modes} role="group" aria-label="Mode">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={m.key === mode}
              onClick={() => setMode(m.key)}
            >
              <Icon name={m.key} size={16} />
              {m.label}
            </button>
          ))}
        </div>
      </Composer>
    </section>
  );
}

function Knowledge({ canConnect }: { canConnect: boolean }) {
  const { authFetch } = useSession();
  const [docs, setDocs] = useState<Documents>("loading");

  useEffect(() => {
    let alive = true;
    authFetch("/api/documents")
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as DocumentRow[];
      })
      .then((rows) => alive && setDocs(rows))
      .catch(() => alive && setDocs("error"));
    return () => {
      alive = false;
    };
  }, [authFetch]);

  if (docs === "loading") {
    return <span className={ui.skeleton} style={{ height: "15rem" }} aria-hidden="true" />;
  }
  if (docs === "error") {
    return <p className={ui.alert}>Could not load your documents. Reload to try again.</p>;
  }
  if (docs.length === 0) {
    return (
      <section className={ui.empty} aria-label="Documents">
        <strong>Nothing to search yet</strong>
        <span>Add documents, then ask about them here.</span>
        <span className={styles.ways}>
          <Link className={ui.button} href="/upload">
            Upload files
          </Link>
          {canConnect && (
            <Link className={ui.secondary} href="/drive">
              Connect Google Drive
            </Link>
          )}
        </span>
      </section>
    );
  }

  const n = (tone: Tone) =>
    docs.filter((d) => documentTone(d.latest_version?.status) === tone).length;
  const recent = [...docs]
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))
    .slice(0, RECENT);
  return (
    <section aria-labelledby="knowledge-title">
      <div className={ui.sectionHead}>
        <h2 id="knowledge-title">Recently updated documents</h2>
        <p className={styles.tally}>
          <span>{n("ok")} ready</span>
          {n("busy") > 0 && <span>{n("busy")} processing</span>}
          {n("bad") > 0 && (
            <span className={styles.attention}>
              {n("bad")} {n("bad") === 1 ? "needs" : "need"} attention
            </span>
          )}
        </p>
      </div>
      <ul className={styles.docs}>
        {recent.map((d) => {
          const status = d.latest_version?.status;
          return (
            <li key={d.id}>
              <FileGlyph type={d.latest_version?.mime_type ?? ""} />
              <span className={styles.docTitle}>{d.title}</span>
              <span className={styles.docSource}>
                {d.source === "gdrive" ? "Google Drive" : "Upload"}
              </span>
              <span className={ui.status} data-tone={documentTone(status)}>
                {status ?? "waiting"}
              </span>
              <span className={styles.docTime}>{d.updated_at ? ago(d.updated_at) : ""}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
