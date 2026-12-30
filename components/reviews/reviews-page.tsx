"use client";

import { useSearchParams } from "next/navigation";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import { useLoad } from "@/components/evaluation/use-load";
import ui from "@/components/ui/ui.module.css";
import { canUploadAnywhere } from "@/lib/access/ability";
import type { Category } from "@/lib/privacy/types";

import { ReviewPage } from "./review-detail";
import { ReviewTable } from "./review-table";
import styles from "./reviews.module.css";

const PATH = "/reviews";
const UUID = /^[0-9a-f-]{36}$/i;

// D-0226: the reviews of personal data have a page of their own.
export function ReviewsPage({ pollMs }: { pollMs?: number }) {
  const access = useAccess();
  const allowed = access.status === "ready" && canUploadAnywhere(access.me, access.ability);
  const open = useSearchParams().get("open");
  const categories = useLoad<Category[]>(allowed ? "/api/privacy/categories" : null);
  const settings = useLoad<{ review_enabled?: boolean }>(allowed ? "/api/privacy/settings" : null);

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!allowed)
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Only people who may add documents review them.</p>
      </div>
    );
  // Only the id goes into the address (FR-WEBPII-02).
  const go = (id: string | null) =>
    window.history.pushState(null, "", id ? `${PATH}?open=${id}` : PATH);
  return (
    <div className={styles.page}>
      {open && UUID.test(open) ? (
        <ReviewPage
          key={open}
          id={open}
          categories={categories.data ?? []}
          onBack={() => go(null)}
          pollMs={pollMs}
        />
      ) : (
        <ReviewTable
          categories={categories.data ?? []}
          reviewOn={settings.data ? settings.data.review_enabled === true : null}
          onOpen={go}
          pollMs={pollMs}
        />
      )}
    </div>
  );
}
