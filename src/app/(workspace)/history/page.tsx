import { Suspense } from "react";
import { requirePermission } from "@/lib/auth/access";
import { history } from "@/lib/intent/service";
import { HistoryPanel } from "@/components/intent/history";

export default function HistoryPage() {
  return <Suspense fallback={<p>Loading history...</p>}><Content /></Suspense>;
}
async function Content() {
  const actor = await requirePermission("history.read");
  const initial = await history(actor);
  return <HistoryPanel key={actor.id + ":" + actor.role} initial={initial} />;
}