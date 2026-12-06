import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, unauthenticated, rejectCrossOrigin } from '@/lib/auth/session';
import { executeWorkflowPlan } from '@/lib/executor/runner';
import type { FailureInjectionMode, PlannedStep } from '@/lib/types';

export async function POST(request: NextRequest) {
  const initialSession = await getServerSession(request.headers);
  if (!initialSession) return unauthenticated();
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  let body: {
    intent?: string;
    steps?: PlannedStep[];
    confirmedHighRisk?: boolean;
    failureInjection?: FailureInjectionMode;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  if (!Array.isArray(body.steps) || body.steps.length === 0) {
    return NextResponse.json({ error: 'Workflow steps array is required' }, { status: 400 });
  }

  const intent = body.intent?.trim() || 'Workflow execution';
  const confirmedHighRisk = body.confirmedHighRisk === true;
  const failureInjection: FailureInjectionMode =
    body.failureInjection === 'transient' || body.failureInjection === 'hard'
      ? body.failureInjection
      : 'none';

  // Read initial session before stream begins (never trust role from request body)
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: string, data: Record<string, unknown>) => {
        const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(frame));
      };

      try {
        await executeWorkflowPlan({
          intent,
          steps: body.steps!,
          confirmedHighRisk,
          failureInjection,
          getLatestSession: async () => {
            const session = await getServerSession(request.headers);
            if (!session || session.userId !== initialSession.userId) {
              throw new Error('Session expired or revoked; sign in again.');
            }
            return session;
          },
          callbacks: {
            onEvent: sendEvent,
          },
        });
      } catch (err) {
        sendEvent('run:complete', {
          status: 'failed',
          error: err instanceof Error ? err.message : 'Unexpected executor error',
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
