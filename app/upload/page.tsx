import { AppShell } from "@/components/app-shell";
import { AccountHeader } from "@/components/auth/account-header";
import { RequireSession } from "@/components/auth/require-session";
import { UploadReport } from "@/components/upload/upload-report";

export default function UploadPage() {
  return (
    <RequireSession>
      <AppShell active="upload">
        <AccountHeader title="Upload documents" />
        <UploadReport />
      </AppShell>
    </RequireSession>
  );
}
