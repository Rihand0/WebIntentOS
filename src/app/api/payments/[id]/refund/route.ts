import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { appendAuditLog } from '@/lib/executor/audit';
import type { Payment } from '@/lib/types';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (session.role !== 'admin') {
    return NextResponse.json(
      { error: `Permission denied: role '${session.role}' cannot refund payments (admin required).` },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let reason = 'Customer requested refund';
  try {
    const body = (await request.json()) as { reason?: string };
    if (body?.reason && body.reason.trim()) {
      reason = body.reason.trim();
    }
  } catch {
    // optional body
  }

  const db = getDb();
  const payment = db
    .prepare('SELECT * FROM payments WHERE UPPER(id) = UPPER(?)')
    .get(id) as Payment | undefined;

  if (!payment) {
    return NextResponse.json({ error: `Payment ${id} not found` }, { status: 404 });
  }
  if (payment.status !== 'succeeded') {
    return NextResponse.json(
      { error: `Only succeeded payments can be refunded (current status: '${payment.status}').` },
      { status: 400 }
    );
  }

  const beforeState = { status: payment.status, refunded_at: payment.refunded_at };
  const refundedAt = new Date().toISOString();

  db.transaction(() => {
    db.prepare(
      `UPDATE payments SET status = 'refunded', refunded_at = ?, refund_reason = ? WHERE id = ?`
    ).run(refundedAt, reason, payment.id);
    db.prepare(`UPDATE orders SET status = 'refunded' WHERE id = ?`).run(payment.order_id);
  })();

  const updated = db.prepare('SELECT * FROM payments WHERE id = ?').get(payment.id) as Payment;

  appendAuditLog({
    runId: `manual-${Date.now().toString(36)}`,
    userName: session.userName,
    role: session.role,
    intent: `[Manual UI] Refund payment ${payment.id}`,
    plan: [{ id: 'manual_1', action: 'refund_payment', params: { paymentId: payment.id, reason } }],
    stepId: 'manual_1',
    action: 'refund_payment',
    params: { paymentId: payment.id, reason },
    status: 'success',
    error: null,
    beforeState,
    afterState: { status: updated.status, refunded_at: updated.refunded_at, refund_reason: reason },
  });

  return NextResponse.json({ payment: updated });
}
