# API Observability Platform

> Self-hosted API proxy gateway with observability, rate limiting, and a KPI dashboard.

A single place to store upstream API credentials (OpenAI, Stripe, Anthropic, custom APIs), issue platform API keys, and route all outbound calls through a proxy that logs every request, enforces rate limits, and surfaces RPM and endpoint metrics.

**Status:** early-stage self-hosted MVP — functional for local and single-instance deployments, not a multi-tenant SaaS.

Maintained by [Flowy Technologies](https://github.com/flowy-technologies).

---

## What it does

Instead of scattering API keys across apps, scripts, and automation tools, you:

1. Create a **project** and add **connectors** (custom upstream services with base URL + auth).
2. Issue **platform API keys** (`sk_flowy_*`) with per-key rate limits.
3. Call upstream APIs through the proxy at `/v1/{connector-slug}/{path}`.
4. Monitor traffic in the dashboard: live RPM, historical series, capacity planning, and per-endpoint breakdown.

---

## Architecture

```mermaid
flowchart LR
    subgraph client [Your app / n8n / curl]
        App[HTTP client]
    end

    subgraph platform [API Observability Platform]
        Proxy["Proxy /v1/connector-slug/..."]
        Dashboard[Dashboard]
        MgmtAPI[Management API]
        RL[Rate limiter Redis]
        DB[(PostgreSQL)]
    end

    subgraph upstream [Upstream APIs]
        APIs[OpenAI / Stripe / custom]
    end

    App -->|"Bearer sk_flowy_*"| Proxy
    Proxy --> RL
    Proxy --> DB
    Proxy --> APIs
    Dashboard --> MgmtAPI
    MgmtAPI --> DB
```

**Data flow**

1. Client sends a request with a platform API key.
2. Proxy resolves the key → project → connector (by slug).
3. Upstream credentials are decrypted and injected (Bearer, header, basic, or none).
4. Response is streamed back; metadata is logged (latency, status, bytes — not bodies).
5. Dashboard reads logs and aggregates KPIs.

---

## Features

| Feature | Description |
|---------|-------------|
| **Projects** | Organize connectors and API keys per project |
| **Custom connectors** | Any upstream: name, slug, base URL, auth type, API key |
| **Platform API keys** | `sk_flowy_*` keys with configurable RPM limits |
| **Proxy gateway** | Path-based routing with auth injection and streaming |
| **Rate limiting** | Redis sliding window per API key |
| **Request logs** | Method, path, status, latency, bytes |
| **KPI dashboard** | Live RPM gauge, 60m / 24h / 7d series, capacity charts, top endpoints |

---

## Quick start

### Prerequisites

- Node.js 20+
- Docker (PostgreSQL + Redis)

### Run locally

```bash
# 1. Start infrastructure
docker compose up -d

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env — set strong ENCRYPTION_KEY and NEXTAUTH_SECRET

# 4. Apply database schema
npm run db:push

# 5. Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000):

1. **Register** at `/register` and sign in.
2. Create a **project** (sidebar → New project).
3. **Connectors** → add an upstream service (e.g. OpenAI).
4. **API Keys** → create a key and copy `sk_flowy_...`.
5. Call the proxy (see below) and check **Overview** / **Logs**.

### Production build

```bash
npm run build
npm start
```

Set `NEXTAUTH_URL` to your public URL and use a managed PostgreSQL + Redis in production.

---

## Configuration

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `ENCRYPTION_KEY` | Secret for AES-256-GCM encryption of upstream API keys (use a long random string) |
| `NEXTAUTH_SECRET` | NextAuth session secret (random string) |
| `NEXTAUTH_URL` | Public app URL (e.g. `https://observability.example.com`) |

Copy from [`.env.example`](.env.example). **Never commit `.env` or use default secrets in production.**

---

## How routing works

All proxied requests use this pattern:

```http
{METHOD} /v1/{connector-slug}/{upstream-path}
Authorization: Bearer sk_flowy_...
```

The `connector-slug` must exist in the **same project** as the platform API key.

### Example — OpenAI

```bash
curl -X POST http://localhost:3000/v1/openai/v1/chat/completions \
  -H "Authorization: Bearer sk_flowy_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "Hello"}]
  }'
```

If your connector slug is `openai-prod`, use `/v1/openai-prod/v1/chat/completions` instead.

### Connector auth types

| Type | Behavior |
|------|----------|
| `BEARER` | `Authorization: Bearer {apiKey}` |
| `HEADER` | Custom header (e.g. `x-api-key`) |
| `BASIC` | `Authorization: Basic ...` |
| `NONE` | No auth injection |

---

## Dashboard

| Route | Purpose |
|-------|---------|
| `/dashboard/[projectId]/overview` | Live RPM, charts, connector and endpoint stats |
| `/dashboard/[projectId]/connectors` | Manage upstream connectors |
| `/dashboard/[projectId]/keys` | Create and revoke platform API keys |
| `/dashboard/[projectId]/logs` | Paginated request log with filters |

**Overview KPIs**

- **Live RPM** — requests in the last minute (gauge vs rate limit).
- **RPM over time** — 60 minutes, 24 hours, or 7 days.
- **Capacity** — requests per hour (24h) or per day (7d).
- **Top endpoints** — breakdown by `METHOD path` per connector.

The 60m view auto-refreshes every 15 seconds.

---

## Integrations

### curl / any HTTP client

Point your client at the platform base URL and use a platform API key in `Authorization`.

### n8n (or other tools in Docker)

- **n8n on the same machine (Docker):** use `http://host.docker.internal:3000` instead of `localhost`.
- **n8n on a remote server:** the platform must be reachable at a public URL (deploy or tunnel). `localhost` on the remote server is not your laptop.

### External automation

Same rule: the proxy must be network-reachable from the caller. Self-host behind HTTPS for production.

---

## Management API

All routes require an authenticated dashboard session (cookie).

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/projects` | List projects |
| `POST` | `/api/projects` | Create project |
| `GET` | `/api/projects/[projectId]` | Project detail + counts |
| `PATCH` | `/api/projects/[projectId]` | Update name / description |
| `DELETE` | `/api/projects/[projectId]` | Delete project (cascade) |
| `GET` | `/api/projects/[projectId]/connectors` | List connectors |
| `POST` | `/api/projects/[projectId]/connectors` | Create connector |
| `PATCH` | `/api/projects/[projectId]/connectors/[id]` | Update connector / rotate API key |
| `DELETE` | `/api/projects/[projectId]/connectors/[id]` | Delete connector |
| `GET` | `/api/projects/[projectId]/keys` | List API keys |
| `POST` | `/api/projects/[projectId]/keys` | Create API key (full key returned once) |
| `DELETE` | `/api/projects/[projectId]/keys/[id]` | Revoke key (soft delete) |
| `GET` | `/api/projects/[projectId]/logs` | Paginated logs (`?page`, `?service`, `?status`) |
| `GET` | `/api/projects/[projectId]/kpi` | KPI aggregates (`?period=60m\|24h\|7d`) |

---

## Security model

| Asset | Storage |
|-------|---------|
| Upstream API keys | AES-256-GCM encrypted at rest (`ENCRYPTION_KEY`) |
| Platform API keys | bcrypt hash only; full key shown once at creation |
| Dashboard | NextAuth session (credentials) |

**Self-hosted notes**

- `/register` is open by default — anyone who can reach your instance can sign up. Restrict network access or put the app behind auth at the reverse-proxy layer if needed.
- Request/response **bodies are not logged** in the MVP (metadata only).
- Rotate `ENCRYPTION_KEY` only with a migration plan (existing encrypted credentials depend on it).

---

## Tech stack

- **Next.js 16** (App Router) + TypeScript
- **PostgreSQL** + Prisma
- **Redis** (rate limiting)
- **NextAuth** (dashboard auth)
- **Recharts** (KPI charts)
- **Docker Compose** (local Postgres + Redis)

---

## Upgrading from legacy schema

If you used the earlier User-scoped schema (no projects):

```bash
pg_dump $DATABASE_URL > backup.sql
npm run db:migrate-data
npm run db:push -- --accept-data-loss
```

This creates a **Default** project per user and migrates connectors, keys, and logs.

---

## Roadmap and limitations

**Current limitations**

- Single-instance self-hosted MVP, not multi-tenant SaaS
- No automated test suite yet
- No CI workflow in the repo
- Endpoint paths are stored as-is (no UUID normalization)
- No request/response body logging
- No alerting or webhooks

**Possible v2**

- Path templates and normalization
- Per-connector or per-key KPI filters
- Optional disable open registration via env
- Export logs / Prometheus metrics
- Alerting on error rate or RPM thresholds

---

## License

MIT — see [LICENSE](LICENSE).
