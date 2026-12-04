import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./server";
import { can, isRole } from "./policy";
import type { Actor, Permission } from "./policy";

// React memoization is request-local, not a shared session cache.
export const getActor = cache(async (): Promise<Actor | null> => {
  await connection();
  const current = await auth.api.getSession({
    headers: await headers(),
  });

  if (!current || !isRole(current.user.role)) return null;

  return {
    id: current.user.id,
    name: current.user.name,
    role: current.user.role,
  };
});

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return actor;
}

export async function requirePermission(
  permission: Permission
): Promise<Actor> {
  const actor = await requireActor();
  if (!can(actor.role, permission)) redirect("/forbidden");
  return actor;
}