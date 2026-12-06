import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAuth, authOrigin } from './config';
import type { Role, SessionUser } from '@/lib/types';

export function isValidRole(value: unknown): value is Role {
  return value === 'viewer' || value === 'analyst' || value === 'admin';
}

// Do not cache or fall back to a demo identity. Roles come from the database.
export async function getServerSession(requestHeaders?: Headers): Promise<SessionUser | null> {
  const result = await getAuth().api.getSession({
    headers: requestHeaders ?? await headers(),
    query: { disableCookieCache: true },
  });
  const user = result?.user;
  if (!user || !isValidRole(user.role)) return null;
  return { userId: user.id, userName: user.name, role: user.role };
}

export function unauthenticated() {
  return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
}

// Business POST routes use a fixed configured origin, never a client-supplied Host.
export function rejectCrossOrigin(request: Request) {
  if (request.headers.get('origin') !== authOrigin()) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }
  return null;
}
