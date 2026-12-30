"use client";

import { useState } from "react";

import { AccessPending } from "@/components/access/access-pending";
import { useAccess } from "@/components/access/access-provider";
import { useLoad } from "@/components/evaluation/use-load";
import { Tabs } from "@/components/ui/tabs";
import ui from "@/components/ui/ui.module.css";
import { isSuperAdmin } from "@/lib/access/ability";
import type { Category } from "@/lib/privacy/types";

import { AuditLog } from "./audit-log";
import { Categories } from "./categories";
import { Outdated } from "./outdated";
import { OverviewPanel } from "./overview";
import { Policies } from "./policies";
import styles from "./privacy.module.css";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "policies", label: "Policies" },
  { key: "categories", label: "Categories" },
  { key: "outdated", label: "Outdated documents" },
  { key: "audit", label: "Audit log" },
] as const;

// FR-WEBPII-25 to FR-WEBPII-31. AC-WEBPII-09: nothing is asked for anybody else.
export function PrivacyPage() {
  const access = useAccess();
  const allowed = access.status === "ready" && isSuperAdmin(access.me);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("overview");
  const categories = useLoad<Category[]>(allowed ? "/api/privacy/categories" : null);

  if (access.status !== "ready") return <AccessPending status={access.status} />;
  if (!allowed)
    return (
      <div className={styles.page}>
        <p className={ui.empty}>Only Super Admins decide about personal data.</p>
      </div>
    );
  const all = categories.data ?? [];
  return (
    <div className={styles.page}>
      <Tabs label="Personal data sections" tabs={[...TABS]} selected={tab} onSelect={setTab}>
        {tab === "overview" && <OverviewPanel categories={all} />}
        {tab === "policies" && <Policies categories={all} />}
        {tab === "categories" && <Categories list={categories} />}
        {tab === "outdated" && <Outdated categories={all} />}
        {tab === "audit" && <AuditLog categories={all} />}
      </Tabs>
    </div>
  );
}
