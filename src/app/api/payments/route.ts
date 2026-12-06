import { getServerSession, unauthenticated } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import type { Payment } from '@/lib/types';

export async function GET(request: NextRequest) {
  if (!(await getServerSession())) return unauthenticated();
  const db = getDb();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim().toLowerCase() || '';
  const status = searchParams.get('status')?.trim().toLowerCase() || '';
  const failureCode = searchParams.get('failureCode')?.trim().toLowerCase() || '';

  const conditions: string[] = [];
  const params: Record<string, string> = {};

  if (query) {
    conditions.push(
      '(LOWER(id) LIKE @q OR LOWER(order_id) LIKE @q OR LOWER(customer_name) LIKE @q OR LOWER(COALESCE(failure_code, \'\')) LIKE @q)'
    );
    params.q = `%${query}%`;
  }
  if (status && status !== 'all') {
    conditions.push('LOWER(status) = @status');
    params.status = status;
  }
  if (failureCode && failureCode !== 'all') {
    conditions.push('LOWER(COALESCE(failure_code, \'\')) = @failureCode');
    params.failureCode = failureCode;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const payments = await db.all(`SELECT * FROM payments ${where} ORDER BY created_at DESC`, params) as Payment[];

  return NextResponse.json({ payments });
}
