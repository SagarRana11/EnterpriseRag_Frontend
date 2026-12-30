"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import { DepartmentView } from "@/components/access/department-view";
import { useDepartmentView } from "@/components/access/use-department-view";
import { useSession } from "@/components/auth/session-provider";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import { Tabs } from "@/components/ui/tabs";
import ui from "@/components/ui/ui.module.css";
import { canManageDocument, canUploadAnywhere, isSuperAdmin } from "@/lib/access/ability";
import { departmentNames, tagsFor, viewDepartments } from "@/lib/access/department-view";
import type { AccessTags } from "@/lib/access/tags";

import { AddDocuments, type AddMode } from "./add-documents";
import { DocumentDetail } from "./document-detail";
import { DocumentTable, type Incoming, type Status } from "./document-table";
import styles from "./documents-page.module.css";
import { SyncedFolders } from "./synced-folders";
import { categoryName, useCategories } from "./use-categories";
import {
  type DriveImport,
  type Row,
  type Timing,
  type Upload,
  useDocuments,
} from "./use-documents";
import { type Notice, useDrive } from "./use-drive";
import { useReviewLinks } from "./use-review-links";

const PATH = "/documents";

const UPLOAD: Record<Upload["state"], Status> = {
  uploading: { text: "Uploading…", tone: "busy" },
  stored: { text: "Uploaded", tone: "idle" },
  error: { text: "Not uploaded", tone: "bad" },
};
const IMPORT: Record<Exclude<DriveImport["state"], "imported" | "unchanged">, Status> = {
  queued: { text: "Waiting to start", tone: "idle" },
  downloading: { text: "Downloading from Drive…", tone: "busy" },
  skipped: { text: "Not imported", tone: "warn" },
  failed: { text: "Import failed", tone: "bad" },
};

const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");

// Spec 016: every document, how it gets in, and how far it got.
export function DocumentsPage(timing: Timing) {
  const { authFetch } = useSession();
  const access = useAccess();
  const { me, ability } = access;
  const params = useSearchParams();
  const openId = params.get("open");
  // FR-WEBACC-03: anyone who may tag documents in some department can upload.
  const canUpload = access.status === "ready" && canUploadAnywhere(me, ability);
  // Drive connector routes are Super Admin only.
  const canUseDrive = access.status === "ready" && isSuperAdmin(me);

  const [notice, setNotice] = useState<Notice>(() => {
    const flag = params.get("gdrive");
    if (flag === "connected") return { kind: "ok", text: "Google Drive connected." };
    if (flag === "error")
      return { kind: "error", text: "Google Drive connection failed. Try again." };
    return null;
  });
  const list = useDocuments(authFetch, { enabled: canUpload, drive: canUseDrive }, timing);
  const google = useDrive(authFetch, canUseDrive, setNotice);
  const categories = useCategories(authFetch, canUpload);
  const reviews = useReviewLinks(authFetch, list.rows);
  const departments = viewDepartments(me);
  const [department, openDepartment] = useDepartmentView(departments);
  const [section, setSection] = useState<"documents" | "folders">("documents");
  const [adding, setAdding] = useState<{ mode: AddMode; files: File[] } | null>(null);
  // Files picked from Drive since the page opened, until their documents exist.
  const [picked, setPicked] = useState<ReadonlyMap<string, { name: string; to: string[] }>>(
    new Map(),
  );
  const [over, setOver] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  // Inside a department new files go there; null when the caller may only read it.
  const own = department && tagsFor(me, ability, department);
  const canAdd = !department || own !== null;

  // FR-WEBDOCS-07: Back returns to the list, a reload keeps the document.
  const setOpen = (id: string | null) => {
    if (id !== openId)
      window.history.pushState(null, "", id ? `${PATH}?open=${encodeURIComponent(id)}` : PATH);
  };

  // What was just added must be in view, also when it went to another department.
  const show = (next: typeof section, ids: string[]) => {
    setAdding(null);
    setOpen(null);
    setSection(next);
    if (department && !ids.includes(department.id)) openDepartment(null);
  };

  const upload = (files: File[], tags: AccessTags) => {
    setNotice(null);
    show("documents", tags.departmentIds);
    list.upload(files, tags);
  };

  // FR-WEBDOCS-04: files can be dropped anywhere in the window.
  const dropped = useEffectEvent((files: File[]) => {
    if (!canUpload || removing || !files.length) return;
    if (adding) setAdding({ mode: "computer", files: [...adding.files, ...files] });
    else if (!department) setAdding({ mode: "computer", files });
    // FR-WEBPII-05: held until a category is chosen.
    else if (own && categories.status !== "off") setAdding({ mode: "computer", files });
    else if (own) upload(files, own);
    else
      setNotice({
        kind: "error",
        text: `You can read ${department.name} documents, but not add any. Nothing was uploaded.`,
      });
  });
  useEffect(() => {
    if (!canUpload) return;
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setOver(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false); // left the window
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // else the browser leaves the page to show the file
      setOver(false);
      dropped(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [canUpload]);

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!canUpload) {
    return (
      <div className={styles.page}>
        <p className={ui.empty}>You cannot file documents in any department.</p>
      </div>
    );
  }

  // FR-WEBUPLOAD-09: the backend decides; 404 means someone already deleted it.
  const remove = async ({ doc }: Row) => {
    setDeleting(true);
    setRemoveError(null);
    try {
      const resp = await authFetch(`/api/documents/${doc.id}`, { method: "DELETE" });
      if (!resp.ok && resp.status !== 404) {
        setRemoveError(
          resp.status === 403
            ? "You are not allowed to delete this document."
            : `Could not delete the document (${resp.status}). Try again.`,
        );
        return;
      }
      list.forget(doc.id);
      setRemoving(null);
      setNotice({ kind: "ok", text: `${doc.title} deleted.` });
    } catch {
      setRemoveError("Could not reach the server. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  const rows = list.rows ?? [];
  const names = (ids: string[] | undefined) => (ids?.length ? departmentNames(me, ids) : undefined);
  const inView = (ids: string[] | undefined) =>
    !department || ids?.includes(department.id) === true;
  const counts = new Map<string, number>();
  for (const id of rows.flatMap((r) => r.doc.department_ids ?? []))
    counts.set(id, (counts.get(id) ?? 0) + 1);
  const shown = rows.filter((r) => inView(r.doc.department_ids));
  const folders = google.folders.filter((f) => inView(f.department_ids));

  // Drive does not say where a waiting or failed file was meant to go after a reload.
  const waiting = list.imports.flatMap((i) =>
    i.state === "imported" || i.state === "unchanged"
      ? []
      : [{ ...i, status: IMPORT[i.state], to: picked.get(i.file_id)?.to }],
  );
  const unplaced = department ? waiting.filter((i) => !i.to).length : 0;
  const incoming: Incoming[] = [
    // Always in view: a failed upload must not hide behind another department.
    ...list.uploads
      .filter((u) => !rows.some((r) => r.doc.id === u.documentId))
      .map((u) => ({
        key: `upload-${u.key}`,
        name: u.name,
        source: "Upload",
        status: UPLOAD[u.state],
        error: u.error,
        filedUnder: names(u.departmentIds),
      })),
    ...waiting
      .filter((i) => inView(i.to))
      .map((i) => ({
        key: `drive-${i.file_id}`,
        name: i.name ?? picked.get(i.file_id)?.name ?? "Drive file",
        source: "Google Drive",
        status: i.status,
        error: i.state === "failed" ? (i.reason ?? undefined) : undefined,
        note: i.state === "skipped" ? (i.reason ?? undefined) : undefined,
        filedUnder: names(i.to),
      })),
  ];
  const notes = new Map(
    list.imports.flatMap((i) =>
      i.state === "unchanged" && i.document_id
        ? [[i.document_id, "Already imported, no changes in Drive."] as const]
        : [],
    ),
  );
  const canManage = (row: Row) => canManageDocument(me, ability, row.doc.department_ids ?? []);
  const opened = openId ? rows.find((r) => r.doc.id === openId) : undefined;
  const backTo = department ? `${department.name} documents` : "All documents";

  const table = (
    <section aria-label="Documents">
      {!list.rows && !list.failed && <p className={ui.muted}>Loading…</p>}
      {list.rows && !shown.length && !incoming.length && (
        <p className={ui.empty}>
          <strong>
            {department ? `No documents in ${department.name} yet` : "No documents yet"}
          </strong>
          {canAdd && "Drop files on this page, or use the button above."}
        </p>
      )}
      {(shown.length > 0 || incoming.length > 0) && (
        <DocumentTable
          authFetch={authFetch}
          incoming={incoming}
          rows={shown}
          notes={notes}
          canManage={canManage}
          reviews={reviews}
          onOpen={(row) => {
            setNotice(null);
            setOpen(row.doc.id);
          }}
          onDelete={(row) => {
            setNotice(null);
            setRemoveError(null);
            setRemoving(row);
          }}
          onAccessSaved={() => void list.load()}
        />
      )}
      {unplaced > 0 && (
        <p className={styles.unplaced}>
          {unplaced === 1
            ? "1 import has no department yet."
            : `${unplaced} imports have no department yet.`}{" "}
          <button type="button" className={ui.textButton} onClick={() => openDepartment(null)}>
            Show all departments
          </button>
        </p>
      )}
    </section>
  );

  return (
    <div className={styles.page}>
      {notice && (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={notice.kind === "error" ? ui.alert : ui.success}
        >
          {notice.text}
        </p>
      )}
      {!list.rows && list.failed && (
        <p role="alert" className={ui.alert}>
          Could not load the documents. Trying again…
        </p>
      )}
      <DepartmentView
        departments={departments}
        selected={department}
        onSelect={(id) => {
          openDepartment(id);
          setOpen(null);
        }}
        counts={list.rows ? counts : undefined}
        total={list.rows ? rows.length : undefined}
        description={
          !department
            ? "Every document you can open. Choose a department to see and add only its files."
            : canAdd
              ? `Files you add or drop here go to ${department.name}.`
              : `You can read ${department.name} documents, but not add any.`
        }
        action={
          canAdd && (
            <button
              className={ui.button}
              type="button"
              onClick={() => setAdding({ mode: "computer", files: [] })}
            >
              <Icon name="plus" size={16} />
              {department ? `Add to ${department.name}` : "Add documents"}
            </button>
          )
        }
        folded={openId !== null}
      >
        {opened ? (
          <DocumentDetail
            key={opened.doc.id}
            authFetch={authFetch}
            row={opened}
            backTo={backTo}
            filedUnder={names(opened.doc.department_ids)}
            canManage={canManage(opened)}
            reviewId={reviews.get(opened.doc.latest_version?.id ?? "")}
            reviewOn={categories.status === "on"}
            onBack={() => setOpen(null)}
            onChanged={list.load}
          />
        ) : openId ? (
          list.rows ? (
            <p className={ui.empty}>
              <strong>This document is gone, or you can no longer open it</strong>
              <button type="button" className={ui.textButton} onClick={() => setOpen(null)}>
                Back to {backTo}
              </button>
            </p>
          ) : (
            <p className={ui.muted}>Loading…</p>
          )
        ) : canUseDrive ? (
          <Tabs
            label="Document sections"
            tabs={[
              {
                key: "documents",
                label: "Documents",
                count: list.rows ? shown.length : undefined,
              },
              { key: "folders", label: "Synced folders", count: folders.length },
            ]}
            selected={section}
            onSelect={setSection}
          >
            {section === "documents" ? (
              table
            ) : (
              <SyncedFolders
                drive={google.drive}
                folders={folders}
                anyFolder={google.folders.length > 0}
                department={department?.name}
                names={names}
                category={
                  categories.status === "on" ? (id) => categoryName(categories.all, id) : null
                }
                busy={google.busy}
                onConnect={() => void google.connect()}
                onDisconnect={() => void google.disconnect()}
                onRemove={(id) => void google.removeFolder(id)}
                onSync={() => void google.sync()}
              />
            )}
          </Tabs>
        ) : (
          table
        )}
      </DepartmentView>

      {adding && (
        <AddDocuments
          authFetch={authFetch}
          department={department}
          mode={adding.mode}
          onMode={(mode) => setAdding({ ...adding, mode })}
          files={adding.files}
          onFiles={(files) => setAdding({ ...adding, files })}
          drive={canUseDrive ? google.drive : null}
          driveBusy={google.busy}
          categories={categories}
          onCategories={() => void categories.load()}
          onConnect={() => {
            setAdding(null); // what went wrong is said on the page
            void google.connect();
          }}
          onUpload={upload}
          onSyncFolder={async (id, tags) => {
            const problem = await google.addFolder(id, tags);
            if (problem) return problem;
            show("folders", tags.departmentIds);
            setNotice({
              kind: "ok",
              text: `Folder added. Its files go to ${departmentNames(me, tags.departmentIds)}.`,
            });
            return null;
          }}
          onImported={(files, tags) => {
            setPicked(
              (all) =>
                new Map([
                  ...all,
                  ...[...files].map(
                    ([id, name]) => [id, { name, to: tags.departmentIds }] as const,
                  ),
                ]),
            );
            show("documents", tags.departmentIds);
            setNotice({
              kind: "ok",
              text: `Importing ${files.size === 1 ? "1 file" : `${files.size} files`} to ${departmentNames(me, tags.departmentIds)}.`,
            });
            void list.load();
          }}
          onClose={() => setAdding(null)}
        />
      )}

      {removing && (
        <Dialog title="Delete document?" onClose={() => !deleting && setRemoving(null)}>
          <p>
            <strong>{removing.doc.title}</strong> stops appearing in search and answers for
            everyone. It cannot be brought back from here.
          </p>
          {removeError && (
            <p className={ui.alert} role="alert">
              {removeError}
            </p>
          )}
          <DialogActions>
            <button
              type="button"
              className={ui.ghost}
              disabled={deleting}
              onClick={() => setRemoving(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={ui.danger}
              disabled={deleting}
              onClick={() => void remove(removing)}
            >
              {deleting ? "Deleting…" : "Delete document"}
            </button>
          </DialogActions>
        </Dialog>
      )}

      {over && !adding && !removing && (
        <div className={styles.over} aria-hidden="true">
          {!canAdd
            ? `You cannot add files to ${department?.name}`
            : department
              ? categories.status === "off"
                ? `Drop to add to ${department.name}`
                : `Drop to add to ${department.name}, then choose a category`
              : "Drop, then choose a department"}
        </div>
      )}
    </div>
  );
}
