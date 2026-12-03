# ShopPulse AI — Multi-Tenant Order & Analytics Copilot

ShopPulse AI is an end-to-end, multi-tenant order analytics platform and AI copilot engineered with strict tenant isolation, a TypeScript Model Context Protocol (MCP) tool server, a PHP 8.4 API gateway with token metering and prompt guardrails, a React + Recharts analytics dashboard, and an automated end-to-end verification suite.

- **Live Interactive Demo:** [https://nourfares-source.github.io/Shoppulse-ai/](https://nourfares-source.github.io/Shoppulse-ai/)
- **Demo Video Walkthrough:** [`demo/demoVid.mp4`](./demo/demoVid.mp4)

---

## Architecture Overview

ShopPulse AI separates data storage, AI tool execution, API security/metering, and frontend telemetry across five layers:

```text
┌─────────────────────┐      X-API-Key       ┌──────────────────────────────┐
│   React + Recharts  │ ───────────────────► │       PHP 8.4 Gateway        │
│    Dashboard UI     │                      │  (Auth, Guardrails, Metering)│
└─────────────────────┘                      └──────────────┬───────────────┘
                                                            │
                                      ┌─────────────────────┴─────────────────────┐
                                      ▼                                           ▼
                       ┌──────────────────────────────┐            ┌──────────────────────────────┐
                       │   TypeScript MCP Tool Server │            │      Groq LLM Inference      │
                       │       (stdio transport)      │            │    (openai/gpt-oss-120b)     │
                       └──────────────┬───────────────┘            └──────────────────────────────┘
                                      │
                                      ▼
                       ┌──────────────────────────────┐
                       │          MySQL 8.0           │
                       │  tenants | orders | usage    │
                       └──────────────────────────────┘
