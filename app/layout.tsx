import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

import { AccessProvider } from "@/components/access/access-provider";
import { SessionProvider } from "@/components/auth/session-provider";

export const metadata: Metadata = { title: "EnterpriseRag" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>
          <AccessProvider>{children}</AccessProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
