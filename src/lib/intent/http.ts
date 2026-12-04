import "server-only";
import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/access";
import { can } from "@/lib/auth/policy";
import type { Permission } from "@/lib/auth/policy";
import { IntentError } from "./contracts";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: {
    "Cache-Control": "no-store",
  } });
}

export async function actorFor(permission: Permission) {
  const actor = await getActor();
  if (!actor) throw new IntentError(401, "Sign in first.");
  if (!can(actor.role, permission))
    throw new IntentError(403, "Permission denied.");
  return actor;
}

export async function postBody(req: Request): Promise<unknown> {
  const base = process.env.BETTER_AUTH_URL;
  if (!base || req.headers.get("origin") !== new URL(base).origin)
    throw new IntentError(403, "Origin does not match BETTER_AUTH_URL.");
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    throw new IntentError(415, "Send application/json.");
  const reader = req.body?.getReader();
  if (!reader) throw new IntentError(400, "Missing JSON body.");
  let bytes = 0;
  const decoder = new TextDecoder();
  let body = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 8192) {
        await reader.cancel();
        throw new IntentError(413, "Request too large.");
      }
      body += decoder.decode(part.value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(body); }
  catch { throw new IntentError(400, "Malformed JSON."); }
}
export function failure(cause: unknown) {
  if (cause instanceof IntentError)
    return json({ error: cause.message }, cause.status);
  console.error("Intent API error");
  return json({ error: "Unexpected server error." }, 500);
}

// Small per-process limiter, not a production distributed quota.
const windows = new Map<string, { count: number; until: number }>();
export function rateLimit(actorId: string, endpoint: string, max: number) {
  const now = Date.now();
  const key = endpoint + ":" + actorId;
  for (const [id, win] of windows)
    if (win.until <= now) windows.delete(id);
  if (!windows.has(key) && windows.size >= 1000)
    throw new IntentError(429, "Server busy. Try again shortly.");
  const win = windows.get(key) ?? { count: 0, until: now + 60_000 };
  if (win.count >= max)
    throw new IntentError(429, "Too many requests. Try again in a minute.");
  win.count++;
  windows.set(key, win);
}