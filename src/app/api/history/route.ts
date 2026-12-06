import { getServerSession, unauthenticated } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { listAuditLogs } from '@/lib/executor/audit';

export async function GET(request: NextRequest) {
  if (!(await getServerSession())) return unauthenticated();
  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status') || undefined;
  const action = searchParams.get('action') || undefined;
  const runId = searchParams.get('runId') || undefined;

  const logs = await listAuditLogs({ status, action, runId, limit: 200 });
  return NextResponse.json({ logs });
}
