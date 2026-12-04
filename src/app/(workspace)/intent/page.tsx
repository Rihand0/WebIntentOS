import { Suspense } from "react";
import { requirePermission } from "@/lib/auth/access";
import { IntentConsole } from "@/components/intent/console";

type Props = { searchParams: Promise<{ prompt?: string | string[] }> };

export default function IntentPage(props: Props) {
  return <Suspense fallback={<p>Opening intent workspace...</p>}>
    <Content {...props} />
  </Suspense>;
}
async function Content({ searchParams }: Props) {
  const actor = await requirePermission("intent.use");
  const { prompt } = await searchParams;
  return <IntentConsole role={actor.role}
    initialPrompt={typeof prompt === "string" ? prompt.slice(0, 500) : ""} />;
}