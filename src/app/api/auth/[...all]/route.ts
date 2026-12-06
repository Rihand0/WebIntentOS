import { getAuth } from '@/lib/auth/config';
import { rejectCrossOrigin } from '@/lib/auth/session';

export const runtime = 'nodejs';

// Deny by default. In particular /sign-up/email, user updates, and admin routes
// are not exposed. Accounts are created through the local trusted CLI.
export async function POST(request: Request) {
  const path = new URL(request.url).pathname;
  if (path !== '/api/auth/sign-in/email' && path !== '/api/auth/sign-out') {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  return getAuth().handler(request);
}
