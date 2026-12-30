import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { PrivacyPage } from "@/components/privacy/privacy-page";

export const metadata: Metadata = { title: "Personal data" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="privacy">
        <AccountHeader
          title="Personal data"
          description="Decide what happens to personal data in documents, and see how it goes."
        />
        <PrivacyPage />
      </AppShell>
    </RequireSession>
  );
}
