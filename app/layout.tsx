import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

import { SessionProvider } from "@/components/auth/session-provider";

export const metadata: Metadata = { title: "EnterpriseRag" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
