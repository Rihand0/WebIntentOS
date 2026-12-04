import { connection } from "next/server";
import { actorFor, failure, json, rateLimit } from "@/lib/intent/http";
import { history } from "@/lib/intent/service";

export async function GET() {
  await connection();
  try {
    const actor = await actorFor("history.read");
    rateLimit(actor.id, "history", 60);
    return json(await history(actor));
  } catch (cause) {
    return failure(cause);
  }
}