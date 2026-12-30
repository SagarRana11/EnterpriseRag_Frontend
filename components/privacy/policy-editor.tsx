"use client";

import { useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { NoticeLine } from "@/components/evaluation/parts";
import { detail, type Notice } from "@/components/evaluation/use-load";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";
import {
  canUse,
  type Draft,
  ruleKey,
  sameDraft,
  toDraft,
  toRules,
  withLock,
  withRule,
} from "@/lib/privacy/draft";
import {
  type Action,
  ACTIONS,
  type EntityInfo,
  type Label,
  LABELS,
  type Policy,
  type PolicyLevel,
  type PolicyView,
} from "@/lib/privacy/types";
import { ACTION_TEXT, LABEL_TEXT, typeName } from "@/lib/privacy/words";

import styles from "./privacy.module.css";

const LOCK_TEXT: Record<Exclude<Action, "keep">, string> = {
  partial: "Locked: at most a part shows",
  alias: "Locked: at least an alias",
  tag: "Locked: always removed",
};

// FR-WEBPII-25 to FR-WEBPII-27: one policy. The draft lives here until it is saved.
export function PolicyEditor({
  view,
  level,
  name,
  address,
  readOnly,
  onChanged,
}: {
  view: PolicyView;
  level: PolicyLevel;
  name: string;
  // Where the newest version is read and a new one is saved.
  address: string;
  readOnly: boolean;
  // Another version is in use now.
  onChanged: () => void;
}) {
  const { authFetch } = useSession();
  const [base, setBase] = useState({ version: view.policy.version, draft: toDraft(view.policy) });
  const [draft, setDraft] = useState<Draft>(base.draft);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newer, setNewer] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const platform = level === "platform";
  const changed = !sameDraft(draft, base.draft);
  const lockOf = (e: EntityInfo) => (platform ? draft.locks[e.entity] : e.locked) ?? null;

  const save = async (over: boolean) => {
    setBusy(true);
    setNotice(null);
    try {
      let version = base.version;
      if (over) {
        const now = await authFetch(address);
        if (!now.ok) throw new Error();
        version = ((await now.json()) as PolicyView).policy.version;
      }
      const resp = await authFetch(address, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          rules: toRules(draft, view.entities),
          ...(platform && { locks: draft.locks }),
          base_version: version,
        }),
      });
      if (resp.ok) {
        const saved = (await resp.json()) as Policy;
        setBase({ version: saved.version, draft });
        setNewer(false);
        setNotice({ kind: "ok", text: `${name} policy saved as version ${saved.version}.` });
        onChanged();
      } else if (resp.status === 409) {
        // The changes stay in the form.
        setNewer(true);
        onChanged();
      } else setNotice({ kind: "error", text: await detail(resp, "Could not save the policy.") });
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  const drop = async () => {
    setBusy(true);
    try {
      const resp = await authFetch(address);
      if (!resp.ok) throw new Error();
      const { policy } = (await resp.json()) as PolicyView;
      setBase({ version: policy.version, draft: toDraft(policy) });
      setDraft(toDraft(policy));
      setNewer(false);
      setNotice(null);
    } catch {
      setNotice({ kind: "error", text: "Could not load the newer version. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {view.cloud_providers.length > 0 && (
        // D-0217
        <p className={ui.notice}>
          Values that stay readable are also sent to {view.cloud_providers.join(" and ")} when
          people ask questions about a document.
        </p>
      )}
      {readOnly && <p className={ui.notice}>This is an earlier version. It cannot be changed.</p>}
      <NoticeLine notice={notice} />
      {newer && (
        <div className={ui.alert} role="alert">
          Someone saved a newer version while you were editing. Your changes are still here and not
          saved.
          <span className={styles.buttons}>
            <button
              type="button"
              className={`${ui.secondary} ${ui.small}`}
              disabled={busy}
              onClick={() => void drop()}
            >
              Drop mine and load the newer one
            </button>
            <button
              type="button"
              className={`${ui.secondary} ${ui.small}`}
              disabled={busy}
              onClick={() => void save(true)}
            >
              Save mine over it
            </button>
          </span>
        </div>
      )}
      <ul className={styles.rules} aria-label={`Rules of ${name}`}>
        {view.entities.map((e) => (
          <TypeRules
            key={e.entity}
            info={e}
            lock={lockOf(e)}
            platform={platform}
            draft={draft}
            readOnly={readOnly || busy}
            onChange={setDraft}
          />
        ))}
      </ul>
      {!readOnly && (
        <div className={styles.save}>
          <span className={ui.muted}>{changed ? "Not saved yet." : "No changes."}</span>
          <button
            type="button"
            className={ui.ghost}
            disabled={!changed || busy}
            onClick={() => setDraft(base.draft)}
          >
            Undo changes
          </button>
          <button
            type="button"
            className={ui.button}
            disabled={!changed || busy}
            onClick={() => setAsking(true)}
          >
            Save policy
          </button>
        </div>
      )}
      {asking && (
        <Dialog title={`Save the ${name} policy?`} onClose={() => !busy && setAsking(false)}>
          <p>
            Documents that wait for a review and are affected are checked again, so their uploaders
            see a new result. Documents that are already indexed do not change. They are listed
            under “Outdated documents”.
          </p>
          <DialogActions>
            <button
              type="button"
              className={ui.ghost}
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={ui.button}
              disabled={busy}
              onClick={() => void save(false)}
            >
              {busy ? "Saving…" : "Save new version"}
            </button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}

function TypeRules({
  info,
  lock,
  platform,
  draft,
  readOnly,
  onChange,
}: {
  info: EntityInfo;
  lock: Action | null;
  platform: boolean;
  draft: Draft;
  readOnly: boolean;
  onChange: (draft: Draft) => void;
}) {
  const { entity } = info;
  const name = typeName(entity);
  const any = draft.rules[ruleKey(entity, null)];
  const own = LABELS.filter((l) => draft.rules[ruleKey(entity, l)]);
  const free = LABELS.filter((l) => !own.includes(l));
  const options = ACTIONS.filter((a) => a !== "partial" || info.partial).map((a) => (
    <option key={a} value={a} disabled={!canUse(a, info, lock)}>
      {ACTION_TEXT[a]}
    </option>
  ));
  const set = (label: Label | null, action: Action | null) =>
    onChange(withRule(draft, entity, label, action));

  return (
    <li aria-label={name}>
      <span className={styles.itemName}>
        <strong>{name}</strong>
        {platform ? (
          <select
            className={ui.input}
            aria-label={`Lock of ${name}`}
            disabled={readOnly}
            value={lock ?? ""}
            onChange={(e) => onChange(withLock(draft, entity, (e.target.value as Action) || null))}
          >
            <option value="">Not locked</option>
            {(["partial", "alias", "tag"] as const)
              .filter((a) => a !== "partial" || info.partial)
              .map((a) => (
                <option key={a} value={a}>
                  {LOCK_TEXT[a]}
                </option>
              ))}
          </select>
        ) : (
          lock &&
          lock !== "keep" && (
            <span className={styles.lock}>
              <Icon name="lock" size={14} /> {LOCK_TEXT[lock]}
            </span>
          )
        )}
      </span>
      <span className={styles.actions}>
        <select
          className={ui.input}
          aria-label={`${name}, everyone`}
          disabled={readOnly}
          value={any ?? ""}
          onChange={(e) => set(null, (e.target.value as Action) || null)}
        >
          {!platform && <option value="">No rule here</option>}
          {options}
        </select>
        {own.map((l) => (
          <span key={l} className={styles.exception}>
            <span>{LABEL_TEXT[l]}</span>
            <select
              className={ui.input}
              aria-label={`${name}, ${LABEL_TEXT[l].toLowerCase()}`}
              disabled={readOnly}
              value={draft.rules[ruleKey(entity, l)]}
              onChange={(e) => set(l, e.target.value as Action)}
            >
              {options}
            </select>
            {!readOnly && (
              <button
                type="button"
                className={ui.iconButton}
                aria-label={`Remove the rule for ${name}, ${LABEL_TEXT[l].toLowerCase()}`}
                onClick={() => set(l, null)}
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </span>
        ))}
        {!readOnly && free.length > 0 && (
          <select
            className={`${ui.input} ${styles.add}`}
            aria-label={`Add a rule for ${name} of one group of people`}
            value=""
            onChange={(e) => set(e.target.value as Label, any ?? "tag")}
          >
            <option value="">Add a rule for…</option>
            {free.map((l) => (
              <option key={l} value={l}>
                {LABEL_TEXT[l]}
              </option>
            ))}
          </select>
        )}
      </span>
    </li>
  );
}
