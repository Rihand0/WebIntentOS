import type { PlannerPlan, UIContext } from '@/lib/types';

function extractPaymentId(text: string): string | null {
  const match = text.match(/\bPAY-\d+\b/i);
  return match ? match[0].toUpperCase() : null;
}

function extractProductTokens(text: string): string[] {
  const explicitIds = text.match(/\bPROD-\d+\b/gi);
  if (explicitIds && explicitIds.length > 0) {
    return Array.from(new Set(explicitIds.map((id) => id.toUpperCase())));
  }

  const knownNames = [
    { key: 'core', id: 'PROD-101' },
    { key: 'pro', id: 'PROD-102' },
    { key: 'enterprise', id: 'PROD-103' },
    { key: 'mesh', id: 'PROD-103' },
    { key: 'taplink', id: 'PROD-104' },
    { key: 'terminal', id: 'PROD-104' },
    { key: 'sentinel', id: 'PROD-105' },
    { key: 'shield', id: 'PROD-105' },
    { key: 'treasury', id: 'PROD-106' },
    { key: 'instantpayout', id: 'PROD-106' },
  ];

  const lower = text.toLowerCase();
  const matched: string[] = [];
  for (const item of knownNames) {
    if (lower.includes(item.key) && !matched.includes(item.id)) {
      matched.push(item.id);
    }
  }
  return matched;
}

export function planWithFallback(intent: string, uiContext?: UIContext): PlannerPlan {
  const trimmed = intent.trim();
  const lower = trimmed.toLowerCase();

  // 1. Ambiguous / underspecified intents -> ask clarifying question
  if (
    lower === 'fix the payment' ||
    lower === 'fix payment' ||
    lower === 'fix it' ||
    lower === 'help' ||
    (lower.includes('fix') && !extractPaymentId(trimmed) && !uiContext?.selectedPaymentId)
  ) {
    return {
      steps: [],
      clarification:
        'Which payment would you like to fix (for example, PAY-1003 or PAY-1004), and should I diagnose the failure or retry the charge?',
    };
  }

  // 2. Compare products
  if (lower.includes('compare') && (lower.includes('product') || lower.includes('prod-'))) {
    const namedTokens = extractProductTokens(trimmed);
    const selected = uiContext?.selectedProductIds ?? [];
    const productIds =
      namedTokens.length >= 2
        ? namedTokens
        : selected.length >= 2
        ? selected
        : lower.includes('three')
        ? ['PROD-101', 'PROD-102', 'PROD-103']
        : [];

    if (productIds.length < 2) {
      return {
        steps: [],
        clarification:
          'Please select at least two products on the Products page or name the products you want to compare.',
      };
    }

    return {
      steps: [
        {
          id: 'step_1',
          action: 'compare_products',
          params: { productIds },
        },
      ],
      clarification: null,
    };
  }

  // 3. Diagnose payment failure ("Find why payment PAY-1003 failed")
  const paymentId = extractPaymentId(trimmed) || uiContext?.selectedPaymentId || null;

  if (
    (lower.includes('why') || lower.includes('diagnose') || lower.includes('reason') || lower.includes('failed')) &&
    paymentId
  ) {
    return {
      steps: [
        {
          id: 'step_1',
          action: 'get_payment_detail',
          params: { paymentId },
        },
        {
          id: 'step_2',
          action: 'diagnose_payment_failure',
          params: { paymentId: '{{step_1.paymentId}}' },
        },
      ],
      clarification: null,
    };
  }

  // 4. Refund payment ("Refund payment PAY-1005")
  if (lower.includes('refund')) {
    if (!paymentId) {
      return {
        steps: [],
        clarification: 'Which payment ID should be refunded (for example, PAY-1005)?',
      };
    }
    return {
      steps: [
        {
          id: 'step_1',
          action: 'refund_payment',
          params: {
            paymentId,
            reason: 'Refund requested via WebIntentOS',
          },
        },
      ],
      clarification: null,
    };
  }

  // 5. Retry payment
  if (lower.includes('retry')) {
    if (!paymentId) {
      return {
        steps: [],
        clarification: 'Which failed payment ID should I retry (for example, PAY-1004)?',
      };
    }
    return {
      steps: [
        {
          id: 'step_1',
          action: 'retry_payment',
          params: { paymentId },
        },
      ],
      clarification: null,
    };
  }

  // 6. Reports & CSV export ("Prepare a report using last month's data")
  if (lower.includes('report') || lower.includes('export') || lower.includes('csv')) {
    const period = lower.includes('last month')
      ? 'last_month'
      : lower.includes('this month')
      ? 'this_month'
      : lower.includes('7 days') || lower.includes('week')
      ? 'last_7_days'
      : 'last_month';
    const reportType = lower.includes('failure') ? 'failure_audit' : 'payments_summary';

    const steps: PlannerPlan['steps'] = [
      {
        id: 'step_1',
        action: 'generate_report',
        params: { period, reportType },
      },
    ];

    if (lower.includes('csv') || lower.includes('export')) {
      steps.push({
        id: 'step_2',
        action: 'export_report_csv',
        params: { reportId: '{{step_1.reportId}}' },
      });
    }

    return { steps, clarification: null };
  }

  // 7. Payment detail lookup
  if (paymentId) {
    return {
      steps: [
        {
          id: 'step_1',
          action: 'get_payment_detail',
          params: { paymentId },
        },
      ],
      clarification: null,
    };
  }

  // 8. Search payments
  if (lower.includes('payment')) {
    const status = lower.includes('fail')
      ? 'failed'
      : lower.includes('refund')
      ? 'refunded'
      : lower.includes('succeed') || lower.includes('paid')
      ? 'succeeded'
      : 'all';
    return {
      steps: [
        {
          id: 'step_1',
          action: 'search_payments',
          params: { status },
        },
      ],
      clarification: null,
    };
  }

  // 9. Search orders
  if (lower.includes('order')) {
    const status = lower.includes('fail')
      ? 'failed'
      : lower.includes('refund')
      ? 'refunded'
      : lower.includes('paid')
      ? 'paid'
      : 'all';
    return {
      steps: [
        {
          id: 'step_1',
          action: 'search_orders',
          params: { status },
        },
      ],
      clarification: null,
    };
  }

  // 10. Direct navigation
  if (lower.includes('history') || lower.includes('audit')) {
    return {
      steps: [{ id: 'step_1', action: 'navigate', params: { route: '/history' } }],
      clarification: null,
    };
  }
  if (lower.includes('product')) {
    return {
      steps: [{ id: 'step_1', action: 'navigate', params: { route: '/products' } }],
      clarification: null,
    };
  }

  return {
    steps: [],
    clarification:
      'Could you clarify your goal? For example, name a payment ID (PAY-1003), ask to compare products, filter orders/payments, or generate a report.',
  };
}
