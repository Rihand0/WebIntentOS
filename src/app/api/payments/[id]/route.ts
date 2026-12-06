import { getServerSession, unauthenticated } from '@/lib/auth/session';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import type { Order, Payment } from '@/lib/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await getServerSession())) return unauthenticated();
  const { id } = await context.params;
  const db = getDb();
  const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1)', [id]) as Payment | undefined;

  if (!payment) {
    return NextResponse.json({ error: `Payment ${id} not found` }, { status: 404 });
  }

  const order = await db.one(`SELECT o.*, p.name as product_name
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       WHERE o.id = $1`, [payment.order_id]) as Order | undefined;

  return NextResponse.json({ payment, order: order ?? null });
}
