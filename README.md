# Autonomous Testing

AI-powered autonomous test creation and execution workspace built with **LangGraph**, **Google Gemini (`@google/generative-ai`)**, **Model Context Protocol (MCP)**, and local embeddings (`@xenova/transformers`).

## Tech Stack

- **Orchestration:** `@langchain/langgraph`, `@langchain/core`
- **LLM:** `@langchain/google-genai`, `@google/generative-ai`
- **Tooling / Protocol:** `@modelcontextprotocol/sdk`
- **Local Embeddings:** `@xenova/transformers`
- **Runtime:** Node.js + `dotenv`

## Project Structure

- `creator_repl.js` — Interactive REPL for drafting and iterating on autonomous test flows
- `runner.js` — Test execution runner
- `langgraph.json` — LangGraph workflow configuration
- `src/` — Agent graph, prompts, and tool integrations
- `tests/` & `data/` — Test definitions and fixtures

## Getting Started

```bash
npm install
```

Configure your local `.env` with your own API keys (never commit real keys):

```env
GEMINI_API_KEY=your_key_here
LANGSMITH_API_KEY=your_key_here
LANGSMITH_TRACING_V2=true
LANGSMITH_PROJECT=autonomous-testing
```

Run the interactive creator or test runner:

```bash
node creator_repl.js
node runner.js
```
