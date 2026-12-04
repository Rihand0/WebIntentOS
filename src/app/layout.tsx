import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./dashboard.css";
import "./auth.css";
import "./intent.css";

export const metadata: Metadata = {
  title: "WebIntentOS | Operations",
  description: "Intent-driven operations workspace",
};

export default function RootLayout({ children }: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}