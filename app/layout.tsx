import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import "./globals.css";

import { AccessProvider } from "@/components/access/access-provider";
import { SessionProvider } from "@/components/auth/session-provider";
import { THEME_SCRIPT } from "@/lib/ui/theme";

// Self-hosted, so builds need no network (licence: app/fonts/OFL.txt).
const sans = localFont({
  src: "./fonts/instrument-sans.woff2",
  weight: "400 700",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "EnterpriseRag", template: "%s | EnterpriseRag" },
  description: "Ask and search your organisation's documents, with the evidence shown.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme is set before first paint by the script, so the server markup differs.
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <SessionProvider>
          <AccessProvider>{children}</AccessProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
