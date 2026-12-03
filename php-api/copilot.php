<?php

declare(strict_types=1);

require_once __DIR__ . '/tenant.php';

applyCorsAndJsonHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendJson(['error' => 'Method not allowed. Use POST.'], 405);
}

$startTime = microtime(true);

try {
    $pdo = getPdo();
    $tenant = resolveTenant($pdo);
    $tenantId = (int) $tenant['id'];

    $quota = assertTenantHasQuota($pdo, $tenant);

    $rawBody = file_get_contents('php://input') ?: '';
    $payload = json_decode($rawBody, true);
    if (!is_array($payload)) {
        $payload = $_POST;
    }

    $prompt = trim((string) ($payload['prompt'] ?? $payload['message'] ?? ''));
    if ($prompt === '') {
        sendJson(['error' => 'prompt is required'], 400);
    }

    // Load tenant-scoped orders for grounded context
    $stmt = $pdo->prepare(
        'SELECT id, customer_name, month_label, amount_usd, status, created_at
         FROM orders
         WHERE tenant_id = :tenant_id
         ORDER BY id DESC'
    );
    $stmt->execute([':tenant_id' => $tenantId]);
    $orders = $stmt->fetchAll();

    $totalAmount = 0.0;
    $paidAmount = 0.0;
    $overdueAmount = 0.0;
    $pendingAmount = 0.0;

    foreach ($orders as $order) {
        $amt = (float) $order['amount_usd'];
        $totalAmount += $amt;
        if ($order['status'] === 'paid') {
            $paidAmount += $amt;
        } elseif ($order['status'] === 'overdue') {
            $overdueAmount += $amt;
        } elseif ($order['status'] === 'pending') {
            $pendingAmount += $amt;
        }
    }

    $contextSummary = sprintf(
        'Tenant: %s (ID %d, Plan: %s). Orders: %d total ($%.2f), Paid: $%.2f, Overdue: $%.2f, Pending: $%.2f.',
        $tenant['company_name'],
        $tenantId,
        $tenant['plan_tier'],
        count($orders),
        $totalAmount,
        $paidAmount,
        $overdueAmount,
        $pendingAmount
    );

    loadProjectEnv();
    $groqKey = trim((string) (getenv('GROQ_API_KEY') ?: ''));
    $modelName = 'shoppulse-grounded-analytics-v1';
    $replyText = '';
    $tokensIn = max(1, (int) ceil((strlen($prompt) + strlen($contextSummary)) / 4));
    $tokensOut = 0;
    $estimatedCostUsd = 0.0;
    $toolCalled = 'get_monthly_revenue_summary';

    if ($groqKey !== '') {
        $modelName = getenv('GROQ_MODEL') ?: 'llama-3.3-70b-versatile';
        $toolCalled = 'groq_chat_with_tenant_orders';

        $ordersJson = json_encode($orders, JSON_UNESCAPED_SLASHES);
        $systemPrompt = "You are ShopPulse AI, an order and revenue copilot for {$tenant['company_name']}. "
            . "Answer strictly using the tenant's provided orders and summary. Never invent numbers.\n"
            . "Summary: {$contextSummary}\n"
            . "Orders JSON: {$ordersJson}";

        $reqBody = json_encode([
            'model' => $modelName,
            'temperature' => 0.2,
            'messages' => [
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => $prompt],
            ],
        ]);

        $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $groqKey,
            ],
            CURLOPT_POSTFIELDS => $reqBody,
            CURLOPT_TIMEOUT => 25,
        ]);

        $respRaw = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($respRaw !== false && $httpCode >= 200 && $httpCode < 300) {
            $respData = json_decode($respRaw, true);
            $replyText = (string) ($respData['choices'][0]['message']['content'] ?? '');
            if (isset($respData['usage']) && is_array($respData['usage'])) {
                $tokensIn = (int) ($respData['usage']['prompt_tokens'] ?? $tokensIn);
                $tokensOut = (int) ($respData['usage']['completion_tokens'] ?? 0);
            }
        } else {
            // Fallback to deterministic local summary if external call fails
            $replyText = buildLocalCopilotReply($prompt, $tenant['company_name'], count($orders), $totalAmount, $paidAmount, $overdueAmount, $pendingAmount, $orders);
            if ($curlErr !== '') {
                $replyText .= " (Note: fallback used due to network error: {$curlErr})";
            }
        }
    } else {
        $replyText = buildLocalCopilotReply($prompt, $tenant['company_name'], count($orders), $totalAmount, $paidAmount, $overdueAmount, $pendingAmount, $orders);
    }

    if ($tokensOut === 0) {
        $tokensOut = max(1, (int) ceil(strlen($replyText) / 4));
    }

    // Simple illustrative metering rate ($0.50 per 1M input tokens, $1.50 per 1M output tokens)
    $estimatedCostUsd = (($tokensIn * 0.50) + ($tokensOut * 1.50)) / 1_000_000;
    $latencyMs = (int) round((microtime(true) - $startTime) * 1000);

    logAiUsage(
        $pdo,
        $tenantId,
        $modelName,
        $tokensIn,
        $tokensOut,
        $latencyMs,
        $estimatedCostUsd,
        $toolCalled
    );

    $updatedUsedTokens = getCurrentMonthTokenUsage($pdo, $tenantId);
    $limit = (int) $tenant['monthly_token_limit'];

    sendJson([
        'tenant' => [
            'id' => $tenantId,
            'company_name' => $tenant['company_name'],
            'plan_tier' => $tenant['plan_tier'],
        ],
        'reply' => $replyText,
        'usage' => [
            'model' => $modelName,
            'tool_called' => $toolCalled,
            'tokens_in' => $tokensIn,
            'tokens_out' => $tokensOut,
            'total_tokens_this_call' => $tokensIn + $tokensOut,
            'latency_ms' => $latencyMs,
            'estimated_cost_usd' => round($estimatedCostUsd, 6),
            'month_used_tokens' => $updatedUsedTokens,
            'monthly_token_limit' => $limit,
            'remaining_tokens' => max(0, $limit - $updatedUsedTokens),
        ],
    ]);
} catch (Throwable $e) {
    sendJson([
        'error' => 'Copilot request failed',
        'details' => $e->getMessage(),
    ], 500);
}

function buildLocalCopilotReply(
    string $prompt,
    string $companyName,
    int $orderCount,
    float $totalAmount,
    float $paidAmount,
    float $overdueAmount,
    float $pendingAmount,
    array $orders
): string {
    $lower = strtolower($prompt);

    if (str_contains($lower, 'overdue')) {
        $overdueList = array_filter($orders, static fn(array $o): bool => $o['status'] === 'overdue');
        $items = [];
        foreach ($overdueList as $o) {
            $items[] = sprintf('%s ($%.2f, %s)', $o['customer_name'], (float) $o['amount_usd'], $o['month_label']);
        }
        $detail = count($items) > 0 ? ' Overdue items: ' . implode(', ', $items) . '.' : '';
        return sprintf(
            'For %s, total overdue balance is $%.2f across %d overdue order(s).%s',
            $companyName,
            $overdueAmount,
            count($overdueList),
            $detail
        );
    }

    if (str_contains($lower, 'paid')) {
        return sprintf(
            'For %s, total paid revenue is $%.2f out of $%.2f total order value (%d order(s)).',
            $companyName,
            $paidAmount,
            $totalAmount,
            $orderCount
        );
    }

    return sprintf(
        'For %s, there are %d order(s) totaling $%.2f (Paid: $%.2f, Overdue: $%.2f, Pending: $%.2f).',
        $companyName,
        $orderCount,
        $totalAmount,
        $paidAmount,
        $overdueAmount,
        $pendingAmount
    );
}