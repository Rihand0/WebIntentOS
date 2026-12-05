import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  getServerSession,
  isValidRole,
  SESSION_COOKIE_NAME,
} from '@/lib/auth/session';

export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({ session });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const role = (body as { role?: unknown })?.role;
  if (!isValidRole(role)) {
    return NextResponse.json(
      { error: 'Invalid role. Must be viewer, analyst, or admin.' },
      { status: 400 }
    );
  }

  const token = createSessionToken(role);
  const res = NextResponse.json({
    ok: true,
    role,
  });
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return res;
}
