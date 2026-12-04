import { connection } from "next/server";
import { z } from "zod";
import { actorFor, failure, json, postBody, rateLimit }
  from "@/lib/intent/http";
import { decideRun } from "@/lib/intent/service";

const Input = z.object({
  id: z.string().uuid(), decision: z.enum(["execute", "cancel"]),
}).strict();

export async function POST(req: Request) {
  await connection();
  try {
    const actor = await actorFor("intent.use");
    rateLimit(actor.id, "decision", 30);
    const parsed = Input.safeParse(await postBody(req));
    if (!parsed.success) return json({ error: "Invalid decision." }, 422);
    return json(await decideRun(actor, parsed.data.id, parsed.data.decision));
  } catch (cause) {
    return failure(cause);
  }
}