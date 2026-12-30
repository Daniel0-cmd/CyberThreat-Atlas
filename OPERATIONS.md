# Architecture and operations

React, TypeScript, Vite, Inter and Lucide provide a same-origin client. The lazy globe renders Natural Earth boundaries via world-atlas and marker positions together in one Canvas 2D frame using a shared D3 orthographic projection. This avoids separate WebGL and overlay frames drifting during interaction. Geography is approximate. No remote tile or font service receives visitor queries.

Node 24 serves dist and JSON. GET /api/public returns approved records, institutions and collection health. POST /api/correct accepts an incident ID and note. POST /api/admin requires a bearer token. Two roles separate public readers and a trusted editor. SQLite is private to the server process. migrations/001.sql is idempotent and runs on startup. Structured JSON columns are validated with Zod before publication. Incident geography joins the specifically identified institution's headquarters. Retrieval, ingestion and update timestamps use UTC.

```mermaid
erDiagram
  institutions o|--o{ institutions : parent
  institutions ||--o{ incidents : reports
  incidents ||--o{ incident_sources : links
  sources ||--o{ incident_sources : evidence
  incidents ||--o{ updates : history
  sources ||--o| queue : candidate
  incidents ||--o{ corrections : feedback
  disabled o|..o{ logs : publisher
  audit }o..o| incidents : editorial_action
```

The last two relationships are logical. Audit stores submitted actions and timestamps. Only successful mutations are logged. This single-editor version has no individual attribution or tamper-resistant ledger.

## Sources and schedule

No third-party provider is preapproved. The following illustrates FEEDS syntax only. The reserved address is intentionally unusable.

```json
[{"endpoint":"https://publisher.invalid/feed.xml","publisher":"Unique publisher","type":"Regulator","reliability":"Primary authority"}]
```

Before enabling a feed, document its operator, permission to retrieve and display metadata, terms URL, licence, rate limits, geography and review date. Configure one unique publisher per feed using a direct public HTTPS RSS 2.0 endpoint. Restrict outbound access at the host to approved destinations and block internal addresses. Never use user-submitted endpoints, secrets in URLs, or banking infrastructure. A robots allowance alone does not grant reuse rights. No public RSS service was tested here. External availability, licensing and limits require operator verification. Fixtures exercise XML processing and policy checks without a network.

In live mode the in-process scheduler checks at startup and once per minute for feeds due after INTERVAL_MINUTES (15–10080, default 60). Choose an interval at least as long as each publisher requires. Manual sync observes the same limits. Responses are cached for 15 minutes. Redirects, missing robots files, explicit crawl delays and denied paths fail closed. Requests time out after 12 seconds and responses are capped at 2 MB. Temporary connection and server failures use exponential backoff. HTTP 429 defers to the next scheduled cycle. Disable a feed on policy changes. Logs count relevant candidates, queue additions and revisions. Failed collection preserves published rows and raises a stale warning. Browser polling runs every minute.

The extractor reads up to 200 RSS items per feed. It uses English headline keywords, exact normalized names and aliases, original HTTPS links and valid publication dates. Unknown or ambiguous matches need assignment. Exact URLs identify articles. Institution, normalized title and first report date suggest duplicate incidents. Editorial review is mandatory for every candidate. A matching headline alone proves nothing. Extend ingest.mjs for additional languages or classifiers and retain the review boundary.

## Editorial policy

Check the named entity, bank status, dates and publicly documented impact. Never enter private details, credentials, leaked records or technical attack instructions. Use Unknown or Not publicly disclosed for missing information. Leave unknown occurrence dates blank. Check the original article and write an independent factual summary and rationale. Use official confirmation for direct authoritative evidence, independent corroboration for separate reliable accounts, and single-source or unverified labels otherwise. Only publish ongoing status with current evidence.

- Major requires confirmed material disruption, financial harm or large-scale compromise.
- Minor requires confirmed limited impact. Resolution alone never reduces severity.
- Threat covers warnings, attempts or explicitly unverified claims without confirmed compromise.
- Leave insufficient evidence unclassified. Preserve the rationale on changes.

Use an existing report ID to associate new coverage, copying the original first report date and revising the public summary. Verify the record and bank before saving. Keep original URLs intact. Merging archives the duplicate and transfers sources and updates. Process corrections by editing the published record with a public change note, then closing feedback. Retraction flags the source and marks all associated reports disputed and retracted pending reassessment. Review all affected records. Do not treat verification flags as a risk rating.

## Deployment

Use a single persistent Node 24 host with durable private storage, a non-root service account and a TLS reverse proxy. Build with npm ci and npm run build, then run npm start in the project root under a supervisor. Set DATA_DIR to the mounted private directory. Keep HOST on loopback behind the proxy. Expose only the application through HTTPS. Restrict /api/admin further by network or identity gateway. Limit request sizes and rates at the edge, strip sensitive logs, rotate the token after access changes and use SQLite online backups with restore tests. The built-in rate limiter keys by socket address, so proxy traffic shares limits. Monitor /api/public for mode, last sync and stale status. Test in staging before public release.

Estimated development cost is $0 on existing hardware. A small persistent host may cost roughly US$5–15/month plus storage, backups, domain and any feed fees. No hosting provider or free-tier entitlement is assumed. Static hosting and ephemeral serverless disks cannot run this design.

## Limits and next steps

The current release targets modest datasets. Explorer paginates locally and the API returns the full public snapshot. Large deployments should add server-side pagination, aggregation, conditional responses and PostgreSQL. Priorities include per-editor identity, richer source conflict detection, multilingual extraction, institution presence history and independent accessibility and security reviews. Live ingestion quality depends on vetted sources and editorial staffing. No production deployment is included.
