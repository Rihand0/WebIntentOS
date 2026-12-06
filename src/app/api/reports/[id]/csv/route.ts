import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, unauthenticated, rejectCrossOrigin } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { buildReportCsv } from '@/lib/reports/generator';
import type { ReportRecord } from '@/lib/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) return unauthenticated();
  if (session.role !== 'analyst' && session.role !== 'admin') {
    return NextResponse.json(
      { error: `Permission denied: role '${session.role}' cannot export CSV (analyst or admin required).` },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const db = getDb();
  const report = await db.one('SELECT * FROM reports WHERE id = $1', [id]) as ReportRecord | undefined;

  if (!report) {
    return NextResponse.json({ error: `Report ${id} not found` }, { status: 404 });
  }

  const csv = buildReportCsv(report);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${report.id}.csv"`,
    },
  });
}
