import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, unauthenticated, rejectCrossOrigin } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { appendAuditLog } from '@/lib/executor/audit';
import type { Payment } from '@/lib/types';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession();
  if (!session) return unauthenticated();
  const rejected = rejectCrossOrigin(_request);
  if (rejected) return rejected;
  if (session.role !== 'admin') {
    return NextResponse.json(
      { error: `Permission denied: role '${session.role}' cannot retry payments (admin required).` },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  return await getDb().transaction(async (db) => {
    const payment = await db.one('SELECT * FROM payments WHERE UPPER(id) = UPPER($1) FOR UPDATE', [id]) as Payment | undefined;

    if (!payment) {
      return NextResponse.json({ error: `Payment ${id} not found` }, { status: 404 });
    }
    if (payment.status !== 'failed') {
      return NextResponse.json(
        { error: `Cannot retry payment ${payment.id} because status is '${payment.status}'.` },
        { status: 400 }
      );
    }

    const beforeState = { status: payment.status, retry_count: payment.retry_count };
    const nonRetryableCodes = new Set(['expired_card', 'invalid_cvc', 'fraud_suspected']);
    const willSucceed = !payment.failure_code || !nonRetryableCodes.has(payment.failure_code);
    const newStatus = willSucceed ? 'succeeded' : 'failed';
    const newRetryCount = payment.retry_count + 1;

    await db.run(`UPDATE payments
       SET status = $1, retry_count = $2, failure_code = $3, failure_reason = $4
       WHERE id = $5`, [newStatus,
      newRetryCount,
      willSucceed ? null : payment.failure_code,
      willSucceed ? null : payment.failure_reason,
      payment.id]);

    if (willSucceed) {
      await db.run(`UPDATE orders SET status = 'paid' WHERE id = $1`, [payment.order_id]);
    }

    const updated = await db.one('SELECT * FROM payments WHERE id = $1', [payment.id]) as Payment;

    await appendAuditLog({
      runId: `manual-${Date.now().toString(36)}`,
      userName: session.userName,
      role: session.role,
      intent: `[Manual UI] Retry payment ${payment.id}`,
      plan: [{ id: 'manual_1', action: 'retry_payment', params: { paymentId: payment.id } }],
      stepId: 'manual_1',
      action: 'retry_payment',
      params: { paymentId: payment.id },
      status: willSucceed ? 'success' : 'failed',
      error: willSucceed ? null : `Gateway declined retry: ${payment.failure_code}`,
      beforeState,
      afterState: { status: updated.status, retry_count: updated.retry_count },
    }, db);

    if (!willSucceed) {
      return NextResponse.json(
        {
          error: `Retry declined by issuer (${payment.failure_code}). Update payment method before retrying.`,
          payment: updated,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ payment: updated });
  });
}
