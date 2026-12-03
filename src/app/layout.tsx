import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./dashboard.css";
import { DashboardShell } from "@/components/dashboard/shell";

export const metadata: Metadata = {
  title: "WebIntentOS | Operations",
  description: "Intent-driven operations workspace",
};

export default function RootLayout({ children }: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <DashboardShell>{children}</DashboardShell>
      </body>
    </html>
  );
}