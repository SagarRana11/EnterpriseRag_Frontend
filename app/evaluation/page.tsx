import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { EvaluationPage } from "@/components/evaluation/evaluation-page";

export const metadata: Metadata = { title: "Evaluation" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="evaluation">
        <AccountHeader
          title="Evaluation"
          description="Check how well the assistant answers, and build the questions that test it."
        />
        <EvaluationPage />
      </AppShell>
    </RequireSession>
  );
}
