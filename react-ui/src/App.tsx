import { FormEvent, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface TenantInfo {
  id: number;
  company_name: string;
  plan_tier: string;
  monthly_token_limit: number;
}

interface OrderRow {
  id: number;
  tenant_id: number;
  customer_name: string;
  month_label: string;
  amount_usd: string | number;
  status: "paid" | "overdue" | "pending";
  created_at: string;
}

interface MonthlySummaryRow {
  month_label: string;
  total_orders: number;
  total_amount_usd: string | number;
  paid_amount_usd: string | number;
  overdue_amount_usd: string | number;
  pending_amount_usd: string | number;
}

interface OrdersApiResponse {
  tenant: TenantInfo;
  order_count: number;
  orders: OrderRow[];
  monthly_summary: MonthlySummaryRow[];
}

interface CopilotUsage {
  model: string;
  tool_called: string;
  tokens_in: number;
  tokens_out: number;
  total_tokens_this_call: number;
  latency_ms: number;
  estimated_cost_usd: number;
  month_used_tokens: number;
  monthly_token_limit: number;
  remaining_tokens: number;
}

const PRESET_TENANTS = [
  { label: "Tenant 1 (key_cedar_111)", apiKey: "key_cedar_111" },
  { label: "Tenant 2 (key_beirut_222)", apiKey: "key_beirut_222" },
];

const IS_GITHUB_PAGES =
  typeof window !== "undefined" &&
  window.location.hostname.endsWith("github.io");

const DEMO_DATASETS: Record<
  string,
  {
    tenant: TenantInfo;
    orders: OrderRow[];
    monthly_summary: MonthlySummaryRow[];
    baseUsedTokens: number;
  }
> = {
  key_cedar_111: {
    tenant: {
      id: 1,
      company_name: "Cedar Logistics LB",
      plan_tier: "pro",
      monthly_token_limit: 500000,
    },
    orders: [
      {
        id: 3,
        tenant_id: 1,
        customer_name: "Maya Khoury",
        month_label: "2026-11",
        amount_usd: "230.00",
        status: "paid",
        created_at: "2026-12-01 12:59:32",
      },
      {
        id: 2,
        tenant_id: 1,
        customer_name: "Karim Mansour",
        month_label: "2026-10",
        amount_usd: "89.00",
        status: "overdue",
        created_at: "2026-12-01 12:59:32",
      },
      {
        id: 1,
        tenant_id: 1,
        customer_name: "Nour Haddad",
        month_label: "2026-10",
        amount_usd: "145.50",
        status: "paid",
        created_at: "2026-12-01 12:59:32",
      },
    ],
    monthly_summary: [
      {
        month_label: "2026-10",
        total_orders: 2,
        total_amount_usd: 234.5,
        paid_amount_usd: 145.5,
        overdue_amount_usd: 89.0,
        pending_amount_usd: 0,
      },
      {
        month_label: "2026-11",
        total_orders: 1,
        total_amount_usd: 230.0,
        paid_amount_usd: 230.0,
        overdue_amount_usd: 0,
        pending_amount_usd: 0,
      },
    ],
    baseUsedTokens: 12450,
  },
  key_beirut_222: {
    tenant: {
      id: 2,
      company_name: "Beirut Retail Group",
      plan_tier: "free",
      monthly_token_limit: 20000,
    },
    orders: [
      {
        id: 4,
        tenant_id: 2,
        customer_name: "Tarek Saleh",
        month_label: "2026-11",
        amount_usd: "310.00",
        status: "overdue",
        created_at: "2026-12-01 12:59:32",
      },
    ],
    monthly_summary: [
      {
        month_label: "2026-11",
        total_orders: 1,
        total_amount_usd: 310.0,
        paid_amount_usd: 0,
        overdue_amount_usd: 310.0,
        pending_amount_usd: 0,
      },
    ],
    baseUsedTokens: 3120,
  },
};

function getDemoOrdersResponse(
  activeKey: string,
  activeStatus: string
): OrdersApiResponse {
  const dataset = DEMO_DATASETS[activeKey];
  if (!dataset) {
    throw new Error("Invalid API key");
  }
  const filteredOrders =
    activeStatus === "all"
      ? dataset.orders
      : dataset.orders.filter((o) => o.status === activeStatus);

  return {
    tenant: dataset.tenant,
    order_count: filteredOrders.length,
    orders: filteredOrders,
    monthly_summary: dataset.monthly_summary,
  };
}

function getDemoCopilotResponse(activeKey: string, promptText: string): {
  reply: string;
  usage: CopilotUsage;
} {
  const dataset = DEMO_DATASETS[activeKey];
  if (!dataset) {
    throw new Error("Invalid API key");
  }

  const overdueOrders = dataset.orders.filter((o) => o.status === "overdue");
  const overdueTotal = overdueOrders.reduce(
    (sum, o) => sum + Number(o.amount_usd || 0),
    0
  );
  const overdueDetails =
    overdueOrders.length > 0
      ? overdueOrders
          .map(
            (o) =>
              `Order #${o.id} (${o.customer_name}, $${Number(
                o.amount_usd
              ).toFixed(2)}, ${o.month_label})`
          )
          .join(", ")
      : "none";

  const tokensIn = 180;
  const tokensOut = 64;
  const totalThisCall = tokensIn + tokensOut;
  const monthUsed = dataset.baseUsedTokens + totalThisCall;

  return {
    reply: `[Static Demo Mode — ${dataset.tenant.company_name}] Overdue balance is $${overdueTotal.toFixed(
      2
    )} across ${overdueOrders.length} order(s): ${overdueDetails}. Question evaluated: "${promptText}"`,
    usage: {
      model: "openai/gpt-oss-120b (demo)",
      tool_called: "get_tenant_orders_summary",
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      total_tokens_this_call: totalThisCall,
      latency_ms: 142,
      estimated_cost_usd: 0.00014,
      month_used_tokens: monthUsed,
      monthly_token_limit: dataset.tenant.monthly_token_limit,
      remaining_tokens: Math.max(
        0,
        dataset.tenant.monthly_token_limit - monthUsed
      ),
    },
  };
}

export default function App() {
  const [apiKey, setApiKey] = useState<string>("key_cedar_111");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummaryRow[]>([]);
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [usingDemoFallback, setUsingDemoFallback] = useState<boolean>(
    IS_GITHUB_PAGES
  );

  const [prompt, setPrompt] = useState<string>(
    "What is our overdue balance and which orders are overdue?"
  );
  const [copilotReply, setCopilotReply] = useState<string>("");
  const [copilotUsage, setCopilotUsage] = useState<CopilotUsage | null>(null);
  const [askingCopilot, setAskingCopilot] = useState<boolean>(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);

  function applyOrdersPayload(typed: OrdersApiResponse) {
    setTenant(typed.tenant);
    setOrders(typed.orders || []);
    setMonthlySummary(
      (typed.monthly_summary || []).map((row) => ({
        ...row,
        total_amount_usd: Number(row.total_amount_usd),
        paid_amount_usd: Number(row.paid_amount_usd),
        overdue_amount_usd: Number(row.overdue_amount_usd),
        pending_amount_usd: Number(row.pending_amount_usd),
      }))
    );
  }

  async function fetchOrdersData(activeKey: string, activeStatus: string) {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      if (IS_GITHUB_PAGES) {
        setUsingDemoFallback(true);
        applyOrdersPayload(getDemoOrdersResponse(activeKey, activeStatus));
        return;
      }

      const query =
        activeStatus !== "all"
          ? `?status=${encodeURIComponent(activeStatus)}`
          : "";
      const res = await fetch(`/api/orders.php${query}`, {
        headers: {
          "X-API-Key": activeKey,
        },
      });
      const text = await res.text();
      let data: OrdersApiResponse & { error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        // Fallback to demo data if static host returns HTML instead of PHP JSON
        setUsingDemoFallback(true);
        applyOrdersPayload(getDemoOrdersResponse(activeKey, activeStatus));
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUsingDemoFallback(false);
      applyOrdersPayload(data);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : "Failed to load tenant orders"
      );
    } finally {
      setLoadingOrders(false);
    }
  }

  useEffect(() => {
    fetchOrdersData(apiKey, statusFilter);
  }, [apiKey, statusFilter]);

  async function handleCopilotSubmit(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;

    setAskingCopilot(true);
    setCopilotError(null);
    try {
      if (usingDemoFallback || IS_GITHUB_PAGES) {
        const demoRes = getDemoCopilotResponse(apiKey, prompt.trim());
        setCopilotReply(demoRes.reply);
        setCopilotUsage(demoRes.usage);
        return;
      }

      const res = await fetch("/api/copilot.php", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify({ prompt: prompt.trim() }),
      });
      const text = await res.text();
      let data: { reply?: string; usage?: CopilotUsage; error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        const demoRes = getDemoCopilotResponse(apiKey, prompt.trim());
        setCopilotReply(demoRes.reply);
        setCopilotUsage(demoRes.usage);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setCopilotReply(data.reply || "");
      setCopilotUsage(data.usage || null);
    } catch (err) {
      setCopilotError(
        err instanceof Error ? err.message : "Copilot request failed"
      );
    } finally {
      setAskingCopilot(false);
    }
  }

  const totalRevenue = orders.reduce(
    (acc, o) => acc + Number(o.amount_usd || 0),
    0
  );
  const paidRevenue = orders
    .filter((o) => o.status === "paid")
    .reduce((acc, o) => acc + Number(o.amount_usd || 0), 0);
  const overdueRevenue = orders
    .filter((o) => o.status === "overdue")
    .reduce((acc, o) => acc + Number(o.amount_usd || 0), 0);

  return (
    <div
      style={{
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        maxWidth: 1120,
        margin: "0 auto",
        padding: "24px 16px 48px",
        color: "#0f172a",
      }}
    >
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginBottom: 24,
          paddingBottom: 16,
          borderBottom: "1px solid #e2e8f0",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>ShopPulse AI</h1>
          <p style={{ margin: "4px 0 0", color: "#475569", fontSize: 14 }}>
            Multi-Tenant Order Analytics &amp; Token-Metered Copilot
          </p>
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          {PRESET_TENANTS.map((preset) => (
            <button
              key={preset.apiKey}
              type="button"
              onClick={() => setApiKey(preset.apiKey)}
              style={{
                padding: "8px 12px",
                borderRadius: 6,
                border: "1px solid #cbd5e1",
                background: apiKey === preset.apiKey ? "#0f172a" : "#ffffff",
                color: apiKey === preset.apiKey ? "#ffffff" : "#0f172a",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              {preset.label}
            </button>
          ))}
          <input
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            aria-label="Tenant API Key"
            placeholder="X-API-Key"
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              width: 170,
            }}
          />
        </div>
      </header>

      {usingDemoFallback && (
        <div
          style={{
            marginBottom: 16,
            padding: "10px 14px",
            borderRadius: 8,
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            color: "#1e40af",
            fontSize: 13,
          }}
        >
          Running interactive static demo data on GitHub Pages. Switch between{" "}
          <code>key_cedar_111</code> and <code>key_beirut_222</code> to test
          tenant isolation, or run the local PHP + MySQL stack for live API calls.
        </div>
      )}

      {tenant && (
        <div
          style={{
            marginBottom: 20,
            padding: "12px 16px",
            borderRadius: 8,
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            display: "flex",
            flexWrap: "wrap",
            gap: 20,
            fontSize: 14,
          }}
        >
          <span>
            <strong>Active Tenant:</strong> {tenant.company_name} (#{tenant.id})
          </span>
          <span>
            <strong>Plan:</strong> {tenant.plan_tier}
          </span>
          <span>
            <strong>Monthly Token Limit:</strong>{" "}
            {tenant.monthly_token_limit.toLocaleString()}
          </span>
        </div>
      )}

      {ordersError && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#991b1b",
            marginBottom: 20,
          }}
        >
          Error loading orders: {ordersError}
        </div>
      )}

      {/* KPI Row */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <KpiCard label="Visible Orders" value={String(orders.length)} />
        <KpiCard label="Total Value" value={`$${totalRevenue.toFixed(2)}`} />
        <KpiCard label="Paid Revenue" value={`$${paidRevenue.toFixed(2)}`} />
        <KpiCard
          label="Overdue Balance"
          value={`$${overdueRevenue.toFixed(2)}`}
        />
      </section>

      {/* Revenue Chart */}
      <section
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          padding: 16,
          marginBottom: 24,
          background: "#ffffff",
        }}
      >
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>
          Monthly Revenue Breakdown (USD)
        </h2>
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySummary}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month_label" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="paid_amount_usd" name="Paid ($)" fill="#16a34a" />
              <Bar
                dataKey="overdue_amount_usd"
                name="Overdue ($)"
                fill="#dc2626"
              />
              <Bar
                dataKey="pending_amount_usd"
                name="Pending ($)"
                fill="#d97706"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Orders Table */}
      <section
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          padding: 16,
          marginBottom: 24,
          background: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>Tenant Orders</h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter orders by status"
            style={{
              padding: "6px 10px",
              borderRadius: 6,
              border: "1px solid #cbd5e1",
              fontSize: 13,
            }}
          >
            <option value="all">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        {loadingOrders ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>Loading orders...</p>
        ) : orders.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: 14 }}>
            No orders found for this tenant and filter.
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 14,
              }}
            >
              <thead>
                <tr
                  style={{
                    textAlign: "left",
                    borderBottom: "2px solid #e2e8f0",
                    color: "#475569",
                  }}
                >
                  <th style={{ padding: "8px 10px" }}>ID</th>
                  <th style={{ padding: "8px 10px" }}>Customer</th>
                  <th style={{ padding: "8px 10px" }}>Month</th>
                  <th style={{ padding: "8px 10px" }}>Amount (USD)</th>
                  <th style={{ padding: "8px 10px" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    style={{ borderBottom: "1px solid #f1f5f9" }}
                  >
                    <td style={{ padding: "8px 10px" }}>#{order.id}</td>
                    <td style={{ padding: "8px 10px" }}>{order.customer_name}</td>
                    <td style={{ padding: "8px 10px" }}>{order.month_label}</td>
                    <td style={{ padding: "8px 10px" }}>
                      ${Number(order.amount_usd).toFixed(2)}
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <strong>{order.status}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* AI Copilot Panel */}
      <section
        style={{
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          padding: 16,
          background: "#ffffff",
        }}
      >
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>
          AI Copilot (Token-Metered)
        </h2>

        <form
          onSubmit={handleCopilotSubmit}
          style={{ display: "flex", gap: 8, marginBottom: 14 }}
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about overdue orders, paid revenue, or monthly totals..."
            style={{
              flex: 1,
              padding: "10px 12px",
              borderRadius: 6,
              border: "1px solid #cbd5e1",
              fontSize: 14,
            }}
          />
          <button
            type="submit"
            disabled={askingCopilot}
            style={{
              padding: "10px 16px",
              borderRadius: 6,
              border: "none",
              background: "#2563eb",
              color: "#ffffff",
              fontWeight: 600,
              cursor: askingCopilot ? "not-allowed" : "pointer",
              fontSize: 14,
            }}
          >
            {askingCopilot ? "Asking..." : "Ask Copilot"}
          </button>
        </form>

        {copilotError && (
          <div
            style={{
              padding: 10,
              borderRadius: 6,
              background: "#fef2f2",
              color: "#991b1b",
              marginBottom: 12,
              fontSize: 13,
            }}
          >
            {copilotError}
          </div>
        )}

        {copilotReply && (
          <div
            style={{
              padding: 14,
              borderRadius: 8,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              marginBottom: 12,
              fontSize: 14,
              lineHeight: 1.5,
            }}
          >
            {copilotReply}
          </div>
        )}

        {copilotUsage && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 16,
              fontSize: 12,
              color: "#475569",
              paddingTop: 8,
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <span>
              <strong>Model:</strong> {copilotUsage.model}
            </span>
            <span>
              <strong>Tokens (In/Out):</strong> {copilotUsage.tokens_in}/
              {copilotUsage.tokens_out}
            </span>
            <span>
              <strong>Est. Cost:</strong> $
              {Number(copilotUsage.estimated_cost_usd).toFixed(6)}
            </span>
            <span>
              <strong>Latency:</strong> {copilotUsage.latency_ms} ms
            </span>
            <span>
              <strong>Month Used / Limit:</strong>{" "}
              {copilotUsage.month_used_tokens.toLocaleString()} /{" "}
              {copilotUsage.monthly_token_limit.toLocaleString()}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: 10,
        padding: 14,
        background: "#ffffff",
      }}
    >
      <div style={{ fontSize: 12, color: "#64748b", marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
    </div>
  );
}