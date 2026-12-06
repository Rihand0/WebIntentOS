import assert from 'node:assert/strict';
import 'dotenv/config';
import pg from 'pg';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3099';

async function parseSse(response) {
  assert.ok(response.ok, `SSE HTTP failed: ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const lines = frame.split('\n');
      let event = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (dataStr) {
        events.push({ event, data: JSON.parse(dataStr) });
      }
    }
  }
  return events;
}

async function signIn(role) {
  const email = process.env['AUTH_TEST_' + role.toUpperCase() + '_EMAIL'];
  const password = process.env['AUTH_TEST_' + role.toUpperCase() + '_PASSWORD'];
  assert.ok(email && password, 'Configure test credentials for ' + role);
  const res = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected session Set-Cookie header');
  return setCookie.split(';')[0];
}

async function runTests() {
  console.log(`Running WebIntentOS stage verification against ${BASE_URL}...\n`);

  // Stage 1: Data & Pages
  assert.equal((await fetch(`${BASE_URL}/api/products`)).status, 401);
  const viewerCookie = await signIn('viewer');
  const analystCookie = await signIn('analyst');
  const adminCookie = await signIn('admin');
  console.log('--- Stage 1: Data, Seed & Authenticated Sessions ---');
  const productsRes = await fetch(`${BASE_URL}/api/products`, { headers: { Cookie: viewerCookie } });
  assert.equal(productsRes.status, 200);
  const { products } = await productsRes.json();
  assert.ok(products.length >= 6, 'Expected >= 6 seeded products');

  const paymentsRes = await fetch(`${BASE_URL}/api/payments`, { headers: { Cookie: viewerCookie } });
  const { payments } = await paymentsRes.json();
  assert.ok(payments.length >= 10, 'Expected >= 10 seeded payments');
  const pay1003 = payments.find((p) => p.id === 'PAY-1003');
  assert.equal(pay1003?.status, 'failed');
  assert.equal(pay1003?.failure_code, 'insufficient_funds');


  // Verify request body role spoofing is ignored (viewer cannot refund even if body says role: admin)
  const spoofAttempt = await fetch(`${BASE_URL}/api/payments/PAY-1005/refund`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
    body: JSON.stringify({ role: 'admin', reason: 'spoof test' }),
  });
  assert.equal(spoofAttempt.status, 403, 'Viewer must be denied refund even with spoofed body role');
  console.log('Stage 1 passed.');

  // Stage 2 & 3: Registry, Permissions & Planner (All 5 Demo Intents)
  console.log('\n--- Stage 2 & 3: Planner, Validator & Permissions ---');

  // Intent 1: Compare these three products
  const plan1Res = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
    body: JSON.stringify({
      intent: 'Compare these three products',
      uiContext: {
        currentRoute: '/products',
        selectedProductIds: ['PROD-101', 'PROD-102', 'PROD-103'],
        selectedPaymentId: null,
        activeFilters: {},
      },
    }),
  });
  const plan1 = await plan1Res.json();
  assert.equal(plan1.plan.clarification, null);
  assert.equal(plan1.validatedSteps[0].action, 'compare_products');
  assert.deepEqual(plan1.validatedSteps[0].params.productIds, ['PROD-101', 'PROD-102', 'PROD-103']);
  assert.equal(plan1.validatedSteps[0].permitted, true);

  // Intent 2: Find why payment PAY-1003 failed
  const plan2Res = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
    body: JSON.stringify({ intent: 'Find why payment PAY-1003 failed' }),
  });
  const plan2 = await plan2Res.json();
  assert.equal(plan2.plan.clarification, null);
  assert.ok(plan2.validatedSteps.some((s) => s.action === 'diagnose_payment_failure'));

  // Intent 3: Prepare a report using last month's data
  const plan3Res = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: analystCookie },
    body: JSON.stringify({ intent: "Prepare a report using last month's data" }),
  });
  const plan3 = await plan3Res.json();
  assert.equal(plan3.plan.clarification, null);
  assert.equal(plan3.validatedSteps[0].action, 'generate_report');
  assert.equal(plan3.validatedSteps[0].permitted, true);

  // Intent 4: Refund payment PAY-1005 (denied for viewer, high-risk confirmation for admin)
  const plan4ViewerRes = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
    body: JSON.stringify({ intent: 'Refund payment PAY-1005' }),
  });
  const plan4Viewer = await plan4ViewerRes.json();
  const refundStepViewer = plan4Viewer.validatedSteps.find((s) => s.action === 'refund_payment');
  assert.ok(refundStepViewer);
  assert.equal(refundStepViewer.permitted, false, 'Refund must be denied for viewer');

  const plan4AdminRes = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ intent: 'Refund payment PAY-1005' }),
  });
  const plan4Admin = await plan4AdminRes.json();
  const refundStepAdmin = plan4Admin.validatedSteps.find((s) => s.action === 'refund_payment');
  assert.equal(refundStepAdmin.permitted, true);
  assert.equal(refundStepAdmin.riskLevel, 'high');

  // Intent 5: Ambiguous intent -> clarifying question
  const plan5Res = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: analystCookie },
    body: JSON.stringify({ intent: 'fix the payment' }),
  });
  const plan5 = await plan5Res.json();
  assert.equal(plan5.plan.steps.length, 0);
  assert.ok(plan5.plan.clarification && plan5.plan.clarification.length > 10);
  console.log('Stage 2 & 3 passed.');

  // Stage 4: Executor, Verifier & SSE Streaming
  console.log('\n--- Stage 4: Executor, Verifier & SSE Streaming ---');
  // Execute Intent 2 (diagnose PAY-1003)
  const exec2Res = await fetch(`${BASE_URL}/api/intent/execute`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
    body: JSON.stringify({
      intent: 'Find why payment PAY-1003 failed',
      steps: plan2.plan.steps,
      confirmedHighRisk: false,
      failureInjection: 'none',
    }),
  });
  const exec2Events = await parseSse(exec2Res);
  assert.ok(exec2Events.some((e) => e.event === 'step:success' && e.data.verified === true));
  assert.ok(exec2Events.some((e) => e.event === 'ui:effect' && e.data.effect.type === 'set_diagnosis'));
  assert.ok(exec2Events.some((e) => e.event === 'run:complete' && e.data.status === 'completed'));

  // Execute Intent 3 + chained export_report_csv using {{step_1.reportId}}
  const execChainRes = await fetch(`${BASE_URL}/api/intent/execute`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: analystCookie },
    body: JSON.stringify({
      intent: "Prepare a report using last month's data and export CSV",
      steps: [
        { id: 'step_1', action: 'generate_report', params: { period: 'last_month' } },
        { id: 'step_2', action: 'export_report_csv', params: { reportId: '{{step_1.reportId}}' } },
      ],
      confirmedHighRisk: false,
      failureInjection: 'none',
    }),
  });
  const execChainEvents = await parseSse(execChainRes);
  assert.ok(execChainEvents.some((e) => e.event === 'ui:effect' && e.data.effect.type === 'download_csv'));
  assert.ok(execChainEvents.some((e) => e.event === 'run:complete' && e.data.status === 'completed'));

  // Execute Intent 4 without confirmation -> blocked
  const exec4Unconfirmed = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        intent: 'Refund payment PAY-1005',
        steps: plan4Admin.plan.steps,
        confirmedHighRisk: false,
      }),
    })
  );
  assert.ok(exec4Unconfirmed.some((e) => e.event === 'run:complete' && e.data.status === 'failed'));

  // Execute Intent 4 as viewer (even pretending confirmed) -> blocked
  const exec4Viewer = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({
        intent: 'Refund payment PAY-1005',
        steps: plan4Admin.plan.steps,
        confirmedHighRisk: true,
      }),
    })
  );
  assert.ok(exec4Viewer.some((e) => e.event === 'step:blocked'));

  // Execute Intent 4 as admin with confirmation -> succeeds and updates PostgreSQL
  const exec4Admin = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        intent: 'Refund payment PAY-1005',
        steps: plan4Admin.plan.steps,
        confirmedHighRisk: true,
      }),
    })
  );
  assert.ok(exec4Admin.some((e) => e.event === 'run:complete' && e.data.status === 'completed'));

  const pay1005After = await (await fetch(`${BASE_URL}/api/payments/PAY-1005`, { headers: { Cookie: viewerCookie } })).json();
  assert.equal(pay1005After.payment.status, 'refunded');
  console.log('Stage 4 passed.');

  // Stage 5: Audit Log & Append-Only Enforcement
  console.log('\n--- Stage 5: Audit Log & Immutability ---');
  const historyRes = await fetch(`${BASE_URL}/api/history`, { headers: { Cookie: viewerCookie } });
  const { logs } = await historyRes.json();
  assert.ok(logs.length >= 5, 'Expected audit log entries');
  const refundAudit = logs.find((l) => l.action === 'refund_payment' && l.status === 'success');
  assert.ok(refundAudit, 'Expected refund_payment audit entry');
  assert.ok(refundAudit.before_state_json?.includes('succeeded'));
  assert.ok(refundAudit.after_state_json?.includes('refunded'));

  assert.ok(process.env.DATABASE_URL, 'DATABASE_URL must point to a disposable test database');
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  async function assertAppendOnly(sql, values = []) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await assert.rejects(client.query(sql, values), /append-only/);
    } finally {
      try { await client.query('ROLLBACK'); } finally { client.release(); }
    }
  }
  try {
    await assertAppendOnly("UPDATE audit_logs SET status = 'tampered' WHERE id = $1", [refundAudit.id]);
    await assertAppendOnly('DELETE FROM audit_logs WHERE id = $1', [refundAudit.id]);
    await assertAppendOnly('TRUNCATE audit_logs');
  } finally {
    await db.end();
  }
  console.log('Stage 5 passed.');

  // Stage 6: Failure Handling & No Blind Payment Retries
  console.log('\n--- Stage 6: Failure Injection & Safe Retry Policy ---');
  // Transient error on safe idempotent action -> retries and succeeds
  const transientSafe = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({
        intent: 'Compare these three products',
        steps: plan1.plan.steps,
        confirmedHighRisk: false,
        failureInjection: 'transient',
      }),
    })
  );
  assert.ok(transientSafe.some((e) => e.event === 'step:retry'), 'Safe action must retry transient error');
  assert.ok(transientSafe.some((e) => e.event === 'run:complete' && e.data.status === 'completed'));

  // Transient error on non-idempotent payment action -> NEVER auto-retried
  const transientPayment = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        intent: 'Retry payment PAY-1004',
        steps: [{ id: 'step_1', action: 'retry_payment', params: { paymentId: 'PAY-1004' } }],
        confirmedHighRisk: true,
        failureInjection: 'transient',
      }),
    })
  );
  assert.equal(
    transientPayment.some((e) => e.event === 'step:retry'),
    false,
    'Payment action must NEVER auto-retry'
  );
  assert.ok(transientPayment.some((e) => e.event === 'step:failed'));

  // Hard failure -> stops cleanly
  const hardFailure = await parseSse(
    await fetch(`${BASE_URL}/api/intent/execute`, {
      method: 'POST',
      headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({
        intent: 'Find why payment PAY-1003 failed',
        steps: plan2.plan.steps,
        confirmedHighRisk: false,
        failureInjection: 'hard',
      }),
    })
  );
  assert.ok(hardFailure.some((e) => e.event === 'step:failed'));
  assert.ok(hardFailure.some((e) => e.event === 'run:complete' && e.data.status === 'failed'));
  console.log('Stage 6 passed.\nALL STAGE TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
