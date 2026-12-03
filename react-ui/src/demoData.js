export const IS_STATIC_DEMO =
  import.meta.env.VITE_DEMO_MODE === 'true' ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io'));

const DEMO_TENANTS = {
  key_cedar_111: {
    ordersPayload: {
      tenant: {
        id: 1,
        company_name: 'Cedar Logistics LB',
        plan_tier: 'pro',
        monthly_token_limit: 500000,
      },
      order_count: 3,
      orders: [
        {
          id: 3,
          tenant_id: 1,
          customer_name: 'Maya Khoury',
          month_label: '2026-11',
          amount_usd: '230.00',
          status: 'paid',
          created_at: '2026-12-01 12:59:32',
        },
        {
          id: 2,
          tenant_id: 1,
          customer_name: 'Karim Mansour',
          month_label: '2026-10',
          amount_usd: '89.00',
          status: 'overdue',
          created_at: '2026-12-01 12:59:32',
        },
        {
          id: 1,
          tenant_id: 1,
          customer_name: 'Nour Haddad',
          month_label: '2026-10',
          amount_usd: '145.50',
          status: 'paid',
          created_at: '2026-12-01 12:59:32',
        },
      ],
      monthly_summary: [
        {
          month_label: '2026-10',
          total_orders: 2,
          total_amount_usd: '234.50',
          paid_amount_usd: '145.50',
          overdue_amount_usd: '89.00',
          pending_amount_usd: '0.00',
        },
        {
          month_label: '2026-11',
          total_orders: 1,
          total_amount_usd: '230.00',
          paid_amount_usd: '230.00',
          overdue_amount_usd: '0.00',
          pending_amount_usd: '0.00',
        },
      ],
    },
    copilotReply: (prompt) => ({
      tenant_id: 1,
      company_name: 'Cedar Logistics LB',
      model: 'openai/gpt-oss-120b (demo)',
      answer: `For Cedar Logistics LB, total recorded revenue across 3 orders is $464.50 ($375.50 paid, $89.00 overdue). The only overdue order is #2 for Karim Mansour ($89.00, 2026-10). Prompt evaluated: "${prompt}"`,
      summary: 'Cedar Logistics LB has $375.50 in paid orders and $89.00 overdue (Karim Mansour).',
      usage: {
        prompt_tokens: 184,
        completion_tokens: 62,
        total_tokens: 246,
        estimated_cost_usd: 0.00014,
      },
    }),
  },
  key_beirut_222: {
    ordersPayload: {
      tenant: {
        id: 2,
        company_name: 'Beirut Retail Group',
        plan_tier: 'free',
        monthly_token_limit: 20000,
      },
      order_count: 1,
      orders: [
        {
          id: 4,
          tenant_id: 2,
          customer_name: 'Tarek Saleh',
          month_label: '2026-11',
          amount_usd: '310.00',
          status: 'overdue',
          created_at: '2026-12-01 12:59:32',
        },
      ],
      monthly_summary: [
        {
          month_label: '2026-11',
          total_orders: 1,
          total_amount_usd: '310.00',
          paid_amount_usd: '0.00',
          overdue_amount_usd: '310.00',
          pending_amount_usd: '0.00',
        },
      ],
    },
    copilotReply: (prompt) => ({
      tenant_id: 2,
      company_name: 'Beirut Retail Group',
      model: 'openai/gpt-oss-120b (demo)',
      answer: `For Beirut Retail Group, there is 1 order totaling $310.00—Order #4 for Tarek Saleh ($310.00, 2026-11), which is currently overdue. Prompt evaluated: "${prompt}"`,
      summary: 'Beirut Retail Group has 1 overdue order (#4, Tarek Saleh) totaling $310.00.',
      usage: {
        prompt_tokens: 162,
        completion_tokens: 54,
        total_tokens: 216,
        estimated_cost_usd: 0.00012,
      },
    }),
  },
};

export function getDemoOrders(apiKey) {
  const entry = DEMO_TENANTS[apiKey];
  if (!entry) {
    throw new Error('Invalid API key');
  }
  return structuredClone(entry.ordersPayload);
}

export function getDemoCopilot(apiKey, prompt) {
  const entry = DEMO_TENANTS[apiKey];
  if (!entry) {
    throw new Error('Invalid API key');
  }
  return entry.copilotReply(prompt);
}