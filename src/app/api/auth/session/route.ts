import { NextResponse } from 'next/server';
import { getServerSession, unauthenticated } from '@/lib/auth/session';

export async function GET() {
  const session = await getServerSession();
  if (!session) return unauthenticated();
  return NextResponse.json({ session }, { headers: { 'Cache-Control': 'no-store' } });
}
// Old POST role switcher intentionally removed. Next.js returns 405.
