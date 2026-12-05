import { getActionCatalogSummary } from '@/lib/actions/registry';
import type { UIContext } from '@/lib/types';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function buildSystemPrompt(): string {
  const actions = getActionCatalogSummary();
  return `You are the workflow planner for WebIntentOS, a Payments and Orders admin dashboard.
Your job is to output the SHORTEST valid workflow plan as strict JSON only — no prose, no markdown fences.

Output schema:
{
  "steps": [
    { "id": "step_1", "action": "<registered_action_name>", "params": { ... } }
  ],
  "clarification": string | null
}

Registered actions:
${JSON.stringify(actions, null, 2)}

Parameter reference rules:
- search_payments: { query?: string, status?: "all"|"succeeded"|"failed"|"refunded"|"pending", failureReason?: string }
- get_payment_detail: { paymentId: string }
- diagnose_payment_failure: { paymentId: string }
- retry_payment: { paymentId: string }
- refund_payment: { paymentId: string, reason?: string }
- search_orders: { query?: string, status?: "all"|"paid"|"failed"|"refunded"|"pending" }
- compare_products: { productIds: string[] (min 2, e.g. ["PROD-101","PROD-102","PROD-103"]) }
- generate_report: { period: "last_month"|"this_month"|"last_7_days"|"all", reportType?: "payments_summary"|"failure_audit" }
- export_report_csv: { reportId: string }
- navigate: { route: "/products"|"/orders"|"/payments"|"/payments/<id>"|"/reports"|"/history" }
- apply_filter: { page: "products"|"orders"|"payments"|"history", filters: Record<string,string> }

Rules:
1. Only use registered action names. Never invent actions.
2. You may pass an earlier step's output into a later step with "{{step_1.fieldName}}" (e.g. "{{step_1.reportId}}" or "{{step_1.paymentId}}").
3. If the user's intent is ambiguous (e.g. "fix the payment" without specifying a payment ID or whether to diagnose/retry/refund), return { "steps": [], "clarification": "<concise question>" }.
4. If uiContext.selectedProductIds has >= 2 items and the user asks to compare "these products", use those productIds.
5. Do not emit unnecessary navigate steps when an action already opens the target view (e.g. compare_products, get_payment_detail, diagnose_payment_failure, generate_report, search_payments, search_orders).`;
}

export async function callGeminiPlanner(params: {
  intent: string;
  uiContext?: UIContext;
  previousError?: string | null;
  validationErrorToFix?: string | null;
  badPreviousOutput?: unknown;
}): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const userParts: string[] = [
    `User intent: ${JSON.stringify(params.intent)}`,
    `UI context: ${JSON.stringify(params.uiContext ?? {})}`,
  ];

  if (params.previousError) {
    userParts.push(`Previous execution error to replan around: ${params.previousError}`);
  }
  if (params.validationErrorToFix) {
    userParts.push(
      `Your previous JSON output was INVALID: ${params.validationErrorToFix}\nPrevious output: ${JSON.stringify(
        params.badPreviousOutput
      )}\nFix the JSON output strictly matching the registered actions and schemas.`
    );
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt() }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userParts.join('\n\n') }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty response');
  }

  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned) as unknown;
}
