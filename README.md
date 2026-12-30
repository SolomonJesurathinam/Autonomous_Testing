<div align="center">

# Autonomous Testing (Prime Council · Agentic QA)

**Multi-agent self-healing browser testing engine powered by LangGraph, Google Gemini, MCP, and Zero-LLM Playwright Export.**

![CI](https://github.com/SolomonJesurathinam/Autonomous_Testing/actions/workflows/ci.yml/badge.svg)
![LangGraph](https://img.shields.io/badge/LangGraph-StateGraph-1C3C3C?style=flat-square)
![MCP](https://img.shields.io/badge/Protocol-MCP-2563EB?style=flat-square)
![Gemini](https://img.shields.io/badge/LLM-Gemini-8B5CF6?style=flat-square)
![Playwright Export](https://img.shields.io/badge/CI_Export-Playwright-2EAD33?style=flat-square)

</div>

---

## Why This Exists

Traditional end-to-end tests shatter the moment a CSS class changes. Pure LLM browser agents are too slow and expensive for every CI commit. **Autonomous Testing bridges both worlds:**

1. **Author in Plain English** (`*.agent.md`) or via the **Interactive AI Recorder REPL**.
2. **Execute & Self-Heal** via the 5-Agent **LangGraph Prime Council** + local semantic selector memory (`AtlasEngine` + `@xenova/transformers`).
3. **Compile to Zero-LLM Playwright `.spec.js`** (`npm run export -- Google`) so CI runs deterministically in milliseconds at **\$0 token cost**.

---

## Architecture: The 5-Agent Prime Council

```mermaid
flowchart LR
    Spec["Plain-English Spec (.agent.md) or REPL Intent"] --> S["1. Strategist<br/>Decomposes Goal"]
    S --> I["2. Inspector<br/>Live DOM + Atlas Vector Memory"]
    I -->|Next Step| E["3. Executor<br/>MCP Browser Bridge"]
    I -->|All Steps Done| Done["HTML Trace + Playwright Export"]
    E --> A["4. Auditor<br/>Verifies UI State"]
    A -->|Verified| M["5. Memoirist<br/>Updates Self-Healing Atlas"]
    A -->|Selector Drift / Retry <= 3| I
    M --> I
```

---

## Key Features (v3.0)

- **Plain-English Markdown Specs (`src/core/SpecParser.js`):** Write tests in `tests/specs/*.agent.md` with `## Data`, `## Steps`, and `## Assertions`
- **Zero-LLM Playwright Compiler (`exporter.js`):** Convert any AI-recorded workflow + self-healed Atlas selectors into standalone Playwright `.spec.js` files
- **Interactive Dark-Mode HTML Trace Reports (`src/utils/ReportHtml.js`):** Visual step latency bars, pass/fail badges, and self-healing telemetry
- **Data-Driven `{{variable}}` Injection:** Recursive template substitution from `data/test_data.json`
- **CI-Safe Exit Codes & Automated Unit Tests:** Exits non-zero on failure; full `node:test` coverage (`npm run test:unit`)

## Quick Start

```bash
cp .env.example .env
npm install
```

```bash
npm run scenarios           # List available JSON workflows in tests/
npm run record              # Launch interactive AI Recorder REPL
npm run run -- Google       # Replay a recorded scenario via the Prime Council
npm run export -- Google    # Compile AI workflow -> zero-LLM Playwright .spec.js
npm run test:unit           # Run unit tests (no LLM key required)
```
