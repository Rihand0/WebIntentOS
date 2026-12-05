import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import type { Order, Payment } from '@/lib/types';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const payment = db
    .prepare('SELECT * FROM payments WHERE UPPER(id) = UPPER(?)')
    .get(id) as Payment | undefined;

  if (!payment) {
    return NextResponse.json({ error: `Payment ${id} not found` }, { status: 404 });
  }

  const order = db
    .prepare(
      `SELECT o.*, p.name as product_name
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       WHERE o.id = ?`
    )
    .get(payment.order_id) as Order | undefined;

  return NextResponse.json({ payment, order: order ?? null });
}
