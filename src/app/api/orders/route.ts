import { getServerSession, unauthenticated } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import type { Order } from '@/lib/types';

export async function GET(request: NextRequest) {
  if (!(await getServerSession())) return unauthenticated();
  const db = getDb();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q')?.trim().toLowerCase() || '';
  const status = searchParams.get('status')?.trim().toLowerCase() || '';

  const conditions: string[] = [];
  const params: Record<string, string> = {};

  if (query) {
    conditions.push(
      '(LOWER(o.id) LIKE @q OR LOWER(o.customer_name) LIKE @q OR LOWER(o.customer_email) LIKE @q OR LOWER(p.name) LIKE @q)'
    );
    params.q = `%${query}%`;
  }
  if (status && status !== 'all') {
    conditions.push('LOWER(o.status) = @status');
    params.status = status;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orders = await db.all(`SELECT o.*, p.name as product_name
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       ${where}
       ORDER BY o.created_at DESC`, params) as Order[];

  return NextResponse.json({ orders });
}
