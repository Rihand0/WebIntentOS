/**
 * WebIntentOS Demo Script
 * Runs the 5 required demo scenarios against a running local server.
 * Usage:
 *   npm run dev (or npm run start) in terminal 1
 *   node scripts/demo.mjs (in terminal 2)
 */

import 'dotenv/config';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function switchRole(role) {
  const email = process.env['AUTH_TEST_' + role.toUpperCase() + '_EMAIL'];
  const password = process.env['AUTH_TEST_' + role.toUpperCase() + '_PASSWORD'];
  if (!email || !password) throw new Error('Configure test credentials for ' + role);
  const res = await fetch(`${BASE_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error('Login failed: ' + res.status);
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
  console.log(`\n[Session] Switched role -> ${role.toUpperCase()}`);
  return cookie;
}

async function planIntent(intent, cookie, uiContext = {}) {
  console.log(`\n[Intent] "${intent}"`);
  const res = await fetch(`${BASE_URL}/api/intent/plan`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ intent, uiContext }),
  });
  const data = await res.json();
  console.log(`  Planner source: ${data.source}`);
  if (data.plan?.clarification) {
    console.log(`  Clarification: ${data.plan.clarification}`);
    return data;
  }
  for (const step of data.validatedSteps || []) {
    console.log(
      `  Step ${step.id}: ${step.action} ${JSON.stringify(step.params)} | risk=${step.riskLevel} | permitted=${step.permitted}`
    );
  }
  return data;
}

async function executePlan(intent, steps, cookie, confirmedHighRisk = false, failureInjection = 'none') {
  const res = await fetch(`${BASE_URL}/api/intent/execute`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ intent, steps, confirmedHighRisk, failureInjection }),
  });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const frames = buf.split('\n\n');
    buf = frames.pop() ?? '';
    for (const frame of frames) {
      const ev = frame.match(/^event:\s*(.+)$/m)?.[1] ?? 'message';
      const dataStr = frame.match(/^data:\s*(.+)$/m)?.[1];
      if (!dataStr) continue;
      const data = JSON.parse(dataStr);
      if (ev === 'step:success') {
        console.log(`  [SSE ${ev}] ${data.stepId} verified=${data.verified}: ${data.verificationMessage}`);
      } else if (ev === 'step:retry' || ev === 'step:failed' || ev === 'step:blocked' || ev === 'run:complete') {
        console.log(`  [SSE ${ev}] ${JSON.stringify(data)}`);
      }
    }
  }
}

async function main() {
  const viewerCookie = await switchRole('viewer');
  const p1 = await planIntent('Compare these three products', viewerCookie, {
    currentRoute: '/products',
    selectedProductIds: ['PROD-101', 'PROD-102', 'PROD-103'],
  });
  await executePlan('Compare these three products', p1.plan.steps, viewerCookie);

  const p2 = await planIntent('Find why payment PAY-1003 failed', viewerCookie);
  await executePlan('Find why payment PAY-1003 failed', p2.plan.steps, viewerCookie);

  const analystCookie = await switchRole('analyst');
  const p3 = await planIntent("Prepare a report using last month's data", analystCookie);
  await executePlan("Prepare a report using last month's data", p3.plan.steps, analystCookie);

  // Denied for viewer
  await planIntent('Refund payment PAY-1005', viewerCookie);

  // Confirmation & execution for admin
  const adminCookie = await switchRole('admin');
  const p4 = await planIntent('Refund payment PAY-1005', adminCookie);
  await executePlan('Refund payment PAY-1005', p4.plan.steps, adminCookie, true);

  // Ambiguous intent
  await planIntent('fix the payment', adminCookie);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
