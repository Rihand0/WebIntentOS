import { Suspense } from "react";
import type { ReactNode } from "react";
import { requireActor } from "@/lib/auth/access";
import { DashboardShell } from "@/components/dashboard/shell";

export default function WorkspaceLayout({ children }: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<p className="wi-auth-wait">Checking session...</p>}>
      <Workspace>{children}</Workspace>
    </Suspense>
  );
}

async function Workspace({ children }: { children: ReactNode }) {
  const actor = await requireActor();
  return <DashboardShell actor={actor}>{children}</DashboardShell>;
}