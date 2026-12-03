CREATE DATABASE IF NOT EXISTS shoppulse_ai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE shoppulse_ai;

-- 1. Tenants (Agencies / Customers using the platform)
CREATE TABLE IF NOT EXISTS tenants (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_name VARCHAR(120) NOT NULL,
    api_key VARCHAR(64) NOT NULL UNIQUE,
    plan_tier ENUM('free', 'pro', 'enterprise') NOT NULL DEFAULT 'free',
    monthly_token_limit INT NOT NULL DEFAULT 50000,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Business Orders (Isolated per tenant via tenant_id)
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    customer_name VARCHAR(120) NOT NULL,
    month_label VARCHAR(20) NOT NULL, -- e.g. '2026-10', '2026-11'
    amount_usd DECIMAL(10, 2) NOT NULL,
    status ENUM('paid', 'overdue', 'pending') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_orders_tenant
        FOREIGN KEY (tenant_id) REFERENCES tenants(id)
        ON DELETE CASCADE,
    INDEX idx_orders_tenant_status (tenant_id, status),
    INDEX idx_orders_tenant_month (tenant_id, month_label)
);

-- 3. AI Usage Logs (Tracks tokens, latency, model, and cost per tenant)
CREATE TABLE IF NOT EXISTS ai_usage_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    model_name VARCHAR(80) NOT NULL,
    tokens_in INT NOT NULL DEFAULT 0,
    tokens_out INT NOT NULL DEFAULT 0,
    latency_ms INT NOT NULL DEFAULT 0,
    estimated_cost_usd DECIMAL(10, 6) NOT NULL DEFAULT 0.000000,
    tool_called VARCHAR(80) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usage_logs_tenant
        FOREIGN KEY (tenant_id) REFERENCES tenants(id)
        ON DELETE CASCADE,
    INDEX idx_usage_tenant_created (tenant_id, created_at)
);

-- Seed sample tenants (ignore if already seeded)
INSERT IGNORE INTO tenants (id, company_name, api_key, plan_tier, monthly_token_limit) VALUES
(1, 'Cedar Logistics LB', 'key_cedar_111', 'pro', 500000),
(2, 'Beirut Retail Group', 'key_beirut_222', 'free', 20000);

-- Seed sample orders across both tenants
-- Note: In real queries, we ALWAYS filter by WHERE tenant_id = ?
INSERT INTO orders (tenant_id, customer_name, month_label, amount_usd, status)
SELECT 1, 'Nour Haddad', '2026-10', 145.50, 'paid'
WHERE NOT EXISTS (SELECT 1 FROM orders WHERE tenant_id = 1 AND customer_name = 'Nour Haddad' AND month_label = '2026-10');

INSERT INTO orders (tenant_id, customer_name, month_label, amount_usd, status)
SELECT 1, 'Karim Mansour', '2026-10', 89.00, 'overdue'
WHERE NOT EXISTS (SELECT 1 FROM orders WHERE tenant_id = 1 AND customer_name = 'Karim Mansour' AND month_label = '2026-10');

INSERT INTO orders (tenant_id, customer_name, month_label, amount_usd, status)
SELECT 1, 'Maya Khoury', '2026-11', 230.00, 'paid'
WHERE NOT EXISTS (SELECT 1 FROM orders WHERE tenant_id = 1 AND customer_name = 'Maya Khoury' AND month_label = '2026-11');

INSERT INTO orders (tenant_id, customer_name, month_label, amount_usd, status)
SELECT 2, 'Tarek Saleh', '2026-11', 310.00, 'overdue'
WHERE NOT EXISTS (SELECT 1 FROM orders WHERE tenant_id = 2 AND customer_name = 'Tarek Saleh' AND month_label = '2026-11');