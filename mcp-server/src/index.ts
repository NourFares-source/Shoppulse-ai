import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getPool } from "./db.js";

const server = new McpServer({
  name: "shoppulse-mcp-server",
  version: "1.0.0",
});

// Tool 1: Fetch orders strictly scoped to one tenant_id
server.tool(
  "get_tenant_orders",
  "Fetch orders for a specific tenant_id, optionally filtered by status or month_label (e.g. '2026-10').",
  {
    tenant_id: z.number().int().positive(),
    status: z.enum(["paid", "overdue", "pending"]).optional(),
    month_label: z.string().min(4).max(20).optional(),
  },
  async ({ tenant_id, status, month_label }) => {
    const pool = getPool();
    const conditions: string[] = ["tenant_id = ?"];
    const params: Array<string | number> = [tenant_id];

    if (status) {
      conditions.push("status = ?");
      params.push(status);
    }
    if (month_label) {
      conditions.push("month_label = ?");
      params.push(month_label);
    }

    const sql = `
      SELECT id, tenant_id, customer_name, month_label, amount_usd, status, created_at
      FROM orders
      WHERE ${conditions.join(" AND ")}
      ORDER BY id DESC
    `;

    const [rows] = await pool.execute(sql, params);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ tenant_id, count: Array.isArray(rows) ? rows.length : 0, orders: rows }, null, 2),
        },
      ],
    };
  }
);

// Tool 2: Summarize revenue & overdue totals for one tenant_id
server.tool(
  "get_monthly_revenue_summary",
  "Get order counts and USD totals (paid, overdue, pending) for a specific tenant_id.",
  {
    tenant_id: z.number().int().positive(),
    month_label: z.string().min(4).max(20).optional(),
  },
  async ({ tenant_id, month_label }) => {
    const pool = getPool();
    const conditions: string[] = ["tenant_id = ?"];
    const params: Array<string | number> = [tenant_id];

    if (month_label) {
      conditions.push("month_label = ?");
      params.push(month_label);
    }

    const sql = `
      SELECT
        tenant_id,
        COUNT(*) AS total_orders,
        COALESCE(SUM(amount_usd), 0) AS total_amount_usd,
        COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_usd ELSE 0 END), 0) AS paid_amount_usd,
        COALESCE(SUM(CASE WHEN status = 'overdue' THEN amount_usd ELSE 0 END), 0) AS overdue_amount_usd,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_usd ELSE 0 END), 0) AS pending_amount_usd
      FROM orders
      WHERE ${conditions.join(" AND ")}
      GROUP BY tenant_id
    `;

    const [rows] = await pool.execute(sql, params);
    const summary = Array.isArray(rows) && rows.length > 0
      ? rows[0]
      : {
          tenant_id,
          total_orders: 0,
          total_amount_usd: 0,
          paid_amount_usd: 0,
          overdue_amount_usd: 0,
          pending_amount_usd: 0,
        };

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(summary, null, 2),
        },
      ],
    };
  }
);

// Tool 3: Inspect tenant plan quota and AI token usage logs
server.tool(
  "get_tenant_usage_summary",
  "Check a tenant's plan tier, monthly token limit, and total logged AI tokens/cost.",
  {
    tenant_id: z.number().int().positive(),
  },
  async ({ tenant_id }) => {
    const pool = getPool();

    const [tenantRows] = await pool.execute(
      `SELECT id, company_name, plan_tier, monthly_token_limit, created_at
       FROM tenants
       WHERE id = ?`,
      [tenant_id]
    );

    const tenant = Array.isArray(tenantRows) && tenantRows.length > 0 ? tenantRows[0] : null;
    if (!tenant) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ error: `Tenant ${tenant_id} not found` }, null, 2),
          },
        ],
      };
    }

    const [usageRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_calls,
         COALESCE(SUM(tokens_in), 0) AS total_tokens_in,
         COALESCE(SUM(tokens_out), 0) AS total_tokens_out,
         COALESCE(SUM(tokens_in + tokens_out), 0) AS total_tokens,
         COALESCE(SUM(estimated_cost_usd), 0) AS total_estimated_cost_usd
       FROM ai_usage_logs
       WHERE tenant_id = ?`,
      [tenant_id]
    );

    const usage = Array.isArray(usageRows) && usageRows.length > 0 ? usageRows[0] : {};

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ tenant, usage }, null, 2),
        },
      ],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("ShopPulse MCP server running over stdio");
}

main().catch((err) => {
  console.error("Fatal MCP server error:", err);
  process.exit(1);
});