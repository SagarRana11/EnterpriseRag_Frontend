import type { Metadata } from "next";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { ReviewsPage } from "@/components/reviews/reviews-page";

export const metadata: Metadata = { title: "Reviews" };

export default function Page() {
  return (
    <RequireSession>
      <AppShell active="reviews">
        <AccountHeader
          title="Reviews"
          description="Check what happens to personal data in a document before people can search it."
        />
        <Suspense>
          <ReviewsPage />
        </Suspense>
      </AppShell>
    </RequireSession>
  );
}
