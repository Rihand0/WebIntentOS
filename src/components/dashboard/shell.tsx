import Link from "next/link";
import type { ReactNode } from "react";

const navigation = [
  ["Overview", "/"],
  ["Products", "/products"],
  ["Orders", "/orders"],
  ["Payments", "/payments"],
  ["Reports", "/reports"],
] as const;

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <div className="wi-shell">
      <aside className="wi-sidebar">
        <Link href="/" className="wi-brand">WebIntentOS</Link>
        <p className="wi-sidebar-caption">Operations workspace</p>
        <nav aria-label="Main navigation">
          {navigation.map(([title, url]) => (
            <Link key={url} href={url} className="wi-nav">
              {title}
            </Link>
          ))}
        </nav>
        <div className="wi-sidebar-caption">
          Local development / simulated data
        </div>
      </aside>
      <div className="wi-main">
        <header className="wi-topbar">
          <span>Workspace / Operations</span>
          <a href="/api/health">Database health</a>
        </header>
        <main className="wi-content">{children}</main>
      </div>
    </div>
  );
}