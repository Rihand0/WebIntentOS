import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { generateAndSaveReport, type ReportPeriod } from '@/lib/reports/generator';
import type { ReportRecord } from '@/lib/types';

export async function GET() {
  const db = getDb();
  const reports = db
    .prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 25')
    .all() as ReportRecord[];
  return NextResponse.json({ reports });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (session.role !== 'analyst' && session.role !== 'admin') {
    return NextResponse.json(
      { error: `Permission denied: role '${session.role}' cannot generate reports (analyst or admin required).` },
      { status: 403 }
    );
  }

  let body: { period?: string; reportType?: string } = {};
  try {
    body = (await request.json()) as { period?: string; reportType?: string };
  } catch {
    // default
  }

  const validPeriods: ReportPeriod[] = ['last_month', 'this_month', 'last_7_days', 'all'];
  const period: ReportPeriod = validPeriods.includes(body.period as ReportPeriod)
    ? (body.period as ReportPeriod)
    : 'last_month';
  const reportType = body.reportType === 'failure_audit' ? 'failure_audit' : 'payments_summary';

  const report = generateAndSaveReport(period, reportType, session.userName);
  return NextResponse.json({ report }, { status: 201 });
}
