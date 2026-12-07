"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { ChangePasswordForm } from "./change-password-form";
import { useSession } from "./session-provider";

// FR-WEBAUTH-08: protected pages redirect to /login and come back after sign-in.
export function RequireSession({ children }: { children: ReactNode }) {
  const { status, user } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") {
      router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
    }
  }, [status, router, pathname]);

  if (status !== "authenticated" || !user) return <p role="status">Loading…</p>;
  if (user.must_change_password) return <ChangePasswordForm />;
  return <>{children}</>;
}
