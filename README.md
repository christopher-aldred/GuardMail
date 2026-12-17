# Guardmail

[![smithery badge](https://smithery.ai/badge/aldred/guard-mail)](https://smithery.ai/servers/aldred/guard-mail)

![Logo](https://github.com/christopher-aldred/GuardMail/blob/main/cropped_text_logo.png?raw=true)

Secure email service with LLM Guard protection, ClamAV attachment scanning,
configurable spam filtering, an MCP server for LLM agents, and a React web UI.

## Release preparation

- [ChatGPT submission guide](docs/chatgpt-submission.md) covers OAuth changes, plugin packaging and reviewer testing.
- [Hosted MCP authorization](docs/mcp-oauth.md) covers OAuth, Redis configuration and client migration.

## Architecture

See [`design.md`](./design.md) and [`requirements.md`](./requirements.md).

| Package               | Description                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| `packages/shared`     | Shared TypeScript types and helpers                                      |
| `packages/api`        | Hono REST API server (auth, emails, settings, email processing pipeline) |
| `packages/mcp-server` | MCP server (stdio + HTTP/SSE) for LLM agents                             |
| `packages/web`        | React + Vite + Tailwind SPA                                              |
| `docker/llm-guard`    | Python FastAPI service wrapping `llm-guard`                              |

External services (via Docker Compose): PostgreSQL, Redis, ClamAV, LLM Guard.

## Quick start (local)

```bash
pnpm install
cp .env.example .env                 # edit if needed
pnpm -r run build                    # typecheck + build all packages
pnpm -r test                         # run unit tests (no Docker required)

# Spin up dependencies + services:
cd docker && docker compose up -d
pnpm --filter @guardmail/api db:migrate # create schema
pnpm --filter @guardmail/api db:seed    # create demo user (demo / demo-password-123)

# Run services in dev:
pnpm --filter @guardmail/api dev        # API on :3000
pnpm --filter @guardmail/mcp-server dev # HTTP MCP on :3001, requires Redis
pnpm --filter @guardmail/web dev        # Web UI on :5173
```

## API

See [`design.md`](./design.md) for the full endpoint table. All endpoints
except `/api/auth/*` and `/api/health` require a `Bearer` JWT.

## MCP Server

The hosted HTTP server uses OAuth by default. Existing clients using static keys must migrate or explicitly enable legacy access on a separate full-access deployment. The Smithery entry point still accepts an API key. Set `MCP_READ_ONLY=true` for mailbox summaries and quota only. See the release guides above for deployment and validation.

## Tests

Run `pnpm -r test` for unit tests. Database integration tests require a separate disposable PostgreSQL database. Never use a production database for tests.
