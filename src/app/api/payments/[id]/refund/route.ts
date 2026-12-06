import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, unauthenticated, rejectCrossOrigin } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { appendAuditLog } from '@/lib/executor/audit';
import type { Payment } from '@/lib/types';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) return unauthenticated();
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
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

  return await getDb().transaction(async (db) => {
    const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1) FOR UPDATE', [id]) as Payment | undefined;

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

    await db.run(`UPDATE payments SET status = 'refunded', refunded_at = $1, refund_reason = $2 WHERE id = $3`, [refundedAt, reason, payment.id]);
    await db.run(`UPDATE orders SET status = 'refunded' WHERE id = $1`, [payment.order_id]);

    const updated = await db.one('SELECT * FROM payments WHERE id = $1', [payment.id]) as Payment;

    await appendAuditLog({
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
    }, db);

    return NextResponse.json({ payment: updated });
  });
}
