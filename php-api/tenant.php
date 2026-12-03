<?php

declare(strict_types=1);

require_once __DIR__ . '/config.php';

function resolveTenant(PDO $pdo): array
{
    $headers = array_change_key_case(getallheaders() ?: [], CASE_LOWER);
    $apiKey = trim((string) ($headers['x-api-key'] ?? ''));

    if ($apiKey !== '') {
        $stmt = $pdo->prepare(
            'SELECT id, company_name, api_key, plan_tier, monthly_token_limit, created_at
             FROM tenants
             WHERE api_key = :api_key
             LIMIT 1'
        );
        $stmt->execute([':api_key' => $apiKey]);
        $tenant = $stmt->fetch();

        if (!$tenant) {
            sendJson(['error' => 'Invalid API key'], 401);
        }

        return $tenant;
    }

    // Fallback for local testing: X-Tenant-Id header or query/body tenant_id
    $rawTenantId = $headers['x-tenant-id']
        ?? $_GET['tenant_id']
        ?? null;

    if ($rawTenantId === null || $rawTenantId === '') {
        sendJson([
            'error' => 'Missing tenant context. Provide X-API-Key header or tenant_id.',
        ], 401);
    }

    if (!ctype_digit((string) $rawTenantId) || (int) $rawTenantId <= 0) {
        sendJson(['error' => 'tenant_id must be a positive integer'], 400);
    }

    $tenantId = (int) $rawTenantId;
    $stmt = $pdo->prepare(
        'SELECT id, company_name, api_key, plan_tier, monthly_token_limit, created_at
         FROM tenants
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->execute([':id' => $tenantId]);
    $tenant = $stmt->fetch();

    if (!$tenant) {
        sendJson(['error' => "Tenant {$tenantId} not found"], 404);
    }

    return $tenant;
}

function getCurrentMonthTokenUsage(PDO $pdo, int $tenantId): int
{
    $stmt = $pdo->prepare(
        'SELECT COALESCE(SUM(tokens_in + tokens_out), 0) AS used_tokens
         FROM ai_usage_logs
         WHERE tenant_id = :tenant_id
           AND YEAR(created_at) = YEAR(CURRENT_DATE())
           AND MONTH(created_at) = MONTH(CURRENT_DATE())'
    );
    $stmt->execute([':tenant_id' => $tenantId]);
    $row = $stmt->fetch();

    return (int) ($row['used_tokens'] ?? 0);
}

function assertTenantHasQuota(PDO $pdo, array $tenant, int $estimatedAdditionalTokens = 0): array
{
    $tenantId = (int) $tenant['id'];
    $limit = (int) $tenant['monthly_token_limit'];
    $usedTokens = getCurrentMonthTokenUsage($pdo, $tenantId);

    if (($usedTokens + $estimatedAdditionalTokens) > $limit) {
        sendJson([
            'error' => 'Monthly token quota exceeded',
            'tenant_id' => $tenantId,
            'plan_tier' => $tenant['plan_tier'],
            'used_tokens' => $usedTokens,
            'monthly_token_limit' => $limit,
        ], 429);
    }

    return [
        'used_tokens' => $usedTokens,
        'monthly_token_limit' => $limit,
        'remaining_tokens' => max(0, $limit - $usedTokens),
    ];
}

function logAiUsage(
    PDO $pdo,
    int $tenantId,
    string $modelName,
    int $tokensIn,
    int $tokensOut,
    int $latencyMs,
    float $estimatedCostUsd,
    ?string $toolCalled = null
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO ai_usage_logs
            (tenant_id, model_name, tokens_in, tokens_out, latency_ms, estimated_cost_usd, tool_called)
         VALUES
            (:tenant_id, :model_name, :tokens_in, :tokens_out, :latency_ms, :estimated_cost_usd, :tool_called)'
    );
    $stmt->execute([
        ':tenant_id' => $tenantId,
        ':model_name' => $modelName,
        ':tokens_in' => max(0, $tokensIn),
        ':tokens_out' => max(0, $tokensOut),
        ':latency_ms' => max(0, $latencyMs),
        ':estimated_cost_usd' => number_format(max(0.0, $estimatedCostUsd), 6, '.', ''),
        ':tool_called' => $toolCalled,
    ]);
}