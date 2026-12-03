<?php

declare(strict_types=1);

require_once __DIR__ . '/tenant.php';

applyCorsAndJsonHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    sendJson(['error' => 'Method not allowed. Use GET.'], 405);
}

try {
    $pdo = getPdo();
    $tenant = resolveTenant($pdo);
    $tenantId = (int) $tenant['id'];

    $status = isset($_GET['status']) && trim((string) $_GET['status']) !== ''
        ? trim((string) $_GET['status'])
        : null;
    $monthLabel = isset($_GET['month_label']) && trim((string) $_GET['month_label']) !== ''
        ? trim((string) $_GET['month_label'])
        : null;

    $allowedStatuses = ['paid', 'overdue', 'pending'];
    if ($status !== null && !in_array($status, $allowedStatuses, true)) {
        sendJson([
            'error' => 'Invalid status filter. Allowed values: paid, overdue, pending.',
        ], 400);
    }

    $conditions = ['tenant_id = :tenant_id'];
    $params = [':tenant_id' => $tenantId];

    if ($status !== null) {
        $conditions[] = 'status = :status';
        $params[':status'] = $status;
    }

    if ($monthLabel !== null) {
        $conditions[] = 'month_label = :month_label';
        $params[':month_label'] = $monthLabel;
    }

    $whereSql = implode(' AND ', $conditions);

    // 1. Tenant-scoped orders list
    $ordersSql = "
        SELECT id, tenant_id, customer_name, month_label, amount_usd, status, created_at
        FROM orders
        WHERE {$whereSql}
        ORDER BY id DESC
    ";
    $ordersStmt = $pdo->prepare($ordersSql);
    $ordersStmt->execute($params);
    $orders = $ordersStmt->fetchAll();

    // 2. Tenant-scoped monthly summary for charts & KPIs
    $summarySql = "
        SELECT
            month_label,
            COUNT(*) AS total_orders,
            COALESCE(SUM(amount_usd), 0) AS total_amount_usd,
            COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_usd ELSE 0 END), 0) AS paid_amount_usd,
            COALESCE(SUM(CASE WHEN status = 'overdue' THEN amount_usd ELSE 0 END), 0) AS overdue_amount_usd,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_usd ELSE 0 END), 0) AS pending_amount_usd
        FROM orders
        WHERE {$whereSql}
        GROUP BY month_label
        ORDER BY month_label ASC
    ";
    $summaryStmt = $pdo->prepare($summarySql);
    $summaryStmt->execute($params);
    $monthlySummary = $summaryStmt->fetchAll();

    sendJson([
        'tenant' => [
            'id' => $tenantId,
            'company_name' => $tenant['company_name'],
            'plan_tier' => $tenant['plan_tier'],
            'monthly_token_limit' => (int) $tenant['monthly_token_limit'],
        ],
        'filters' => [
            'status' => $status,
            'month_label' => $monthLabel,
        ],
        'order_count' => count($orders),
        'orders' => $orders,
        'monthly_summary' => $monthlySummary,
    ]);
} catch (Throwable $e) {
    sendJson([
        'error' => 'Failed to fetch orders',
        'details' => $e->getMessage(),
    ], 500);
}