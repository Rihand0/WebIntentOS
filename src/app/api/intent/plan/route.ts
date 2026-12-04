import { connection } from "next/server";
import { z } from "zod";
import { actorFor, failure, json, postBody, rateLimit }
  from "@/lib/intent/http";
import { createRun } from "@/lib/intent/service";

const Input = z.object({
  prompt: z.string().trim().min(3).max(500),
}).strict();

export async function POST(req: Request) {
  await connection();
  try {
    const actor = await actorFor("intent.use");
    rateLimit(actor.id, "plan", 12);
    const parsed = Input.safeParse(await postBody(req));
    if (!parsed.success) return json({ error: "Enter 3-500 characters." }, 422);
    return json(await createRun(actor, parsed.data.prompt), 201);
  } catch (cause) {
    return failure(cause);
  }
}