import Link from "next/link";
import type { ReactNode } from "react";
import { can } from "@/lib/auth/policy";
import type { Actor, Permission } from "@/lib/auth/policy";
import { SignOut } from "@/components/auth/sign-out";

const navigation: {
  title: string; url: string; permission: Permission;
}[] = [
  { title: "Overview", url: "/", permission: "overview.read" },
  { title: "Products", url: "/products", permission: "products.read" },
  { title: "Orders", url: "/orders", permission: "orders.read" },
  { title: "Payments", url: "/payments", permission: "payments.read" },
  { title: "Intent", url: "/intent", permission: "intent.use" },
  { title: "History", url: "/history", permission: "history.read" },
  { title: "Reports", url: "/reports", permission: "reports.read" },
];

export function DashboardShell({ actor, children }: {
  actor: Actor; children: ReactNode;
}) {
  return (
    <div className="wi-shell">
      <aside className="wi-sidebar">
        <Link href="/" className="wi-brand">WebIntentOS</Link>
        <p className="wi-sidebar-caption">Operations workspace</p>
        <nav aria-label="Main navigation">
          {navigation.filter((n) => can(actor.role, n.permission))
            .map((n) => (
              <Link key={n.url} href={n.url} className="wi-nav">
                {n.title}
              </Link>
            ))}
        </nav>
        <p className="wi-sidebar-caption">Simulated data</p>
      </aside>
      <div className="wi-main">
        <header className="wi-topbar">
          <span>Workspace / Operations</span>
          <div className="wi-auth-account">
            <span>{actor.name} · {actor.role}</span>
            <SignOut />
          </div>
        </header>
        <main className="wi-content">{children}</main>
      </div>
    </div>
  );
}