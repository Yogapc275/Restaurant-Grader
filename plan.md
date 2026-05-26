# Restaurant Grader — Implementation Plan

This document is the build spec for Claude Code. The Restaurant Grader is a **new standalone application**, built from scratch in its own repository, separate from the existing online-ordering product. There is no shared codebase, database, queue, or worker process — everything below is provisioned and written from zero. The two products may exchange data later via API (the grader pushes leads into the ordering product's CRM), but they are deployed and operated independently.

The grader needs its own Postgres, its own Redis, its own worker processes, and its own deployment pipeline. Treat this as a greenfield project.

## Goal

A public-facing tool that takes a restaurant name + city, identifies the business on Google Places, runs six parallel analyzers against external APIs, and produces a scored report comparing the restaurant to its local competitors on Google Business Profile health, review reputation, website + SEO, and online ordering presence. The report is shareable via URL and captures the visitor's email as a sales lead.

## Non-goals

- Do not build a generic SEO audit tool. Scope is restaurants only.
- Do not store Google Places raw payloads beyond Google's ToS-allowed TTL.
- Do not build a custom captcha or rate limiter when Cloudflare Turnstile + Redis token buckets suffice.
- Do not split this into microservices. It is a single deployable service (API + workers) plus a Next.js frontend.
- Do not couple the grader's database to the ordering product. Integration is one-way, via outbound webhooks/API calls only.

## Architecture summary

Request flow:

1. User submits restaurant name + city → API hits Google Places Text Search → returns 3-5 candidates → user disambiguates and picks one.
2. API creates a `Scan` row (status `pending`) and enqueues six analyzer jobs to BullMQ. Returns `scan_id` immediately.
3. Frontend subscribes to scan updates via SSE on `/scans/:id/stream`.
4. Workers run analyzers in parallel against external APIs, each writing to `scan_analyzer_runs` and emitting progress events.
5. When all analyzers complete (or timeout at 90s), the aggregator computes scores, writes findings, generates the LLM narrative, and marks the scan `completed`.
6. Frontend redirects to `/r/:share_slug` showing the full report with a demo-booking CTA.

## Tech stack

Everything below is provisioned from scratch. No "use what's already there" — there is nothing already there.

**Application:**

- Backend: TypeScript + NestJS, modular monolith (single deployable, multiple modules)
- ORM: Prisma (fastest to get running cleanly; switch to Drizzle only if the team prefers SQL-first)
- Queue: BullMQ
- Browser automation: Playwright, self-hosted in worker containers
- LLM: Anthropic Claude (Haiku for sentiment, Sonnet for narrative) via `@anthropic-ai/sdk`
- Email: Resend
- Bot protection: Cloudflare Turnstile
- Frontend: Next.js 14+ (App Router, server components), deployed separately from the API

**Infrastructure (provision before any code is written):**

- **Postgres 15+** — managed (AWS RDS, Neon, Supabase, or Railway). Single primary, daily backups, point-in-time recovery on. Min spec: 2 vCPU / 4GB RAM for dev, 4 vCPU / 8GB for prod.
- **Redis 7+** — managed (AWS ElastiCache, Upstash, or Railway). Two logical DBs: DB 0 for BullMQ, DB 1 for cache. Min spec: 1GB RAM for dev, 4GB for prod.
- **Object storage** — S3 or Cloudflare R2 for generated PDF reports and OG card images. R2 preferred (no egress fees).
- **Container hosting** — AWS ECS Fargate, Fly.io, or Railway. The API and worker run as separate services (same container image, different start commands).
- **CI/CD** — GitHub Actions: test on PR, build container image on merge to main, deploy on tag.
- **DNS + CDN** — Cloudflare. Free tier is fine; Turnstile lives here too.
- **Monitoring** — Sentry (errors) + a metrics provider (Grafana Cloud, Datadog, or Better Stack — Better Stack is cheapest for small teams).

The API service and the worker service share the same code repository and container image. They differ only in the entrypoint: API runs the HTTP server, worker runs the BullMQ consumers. This keeps the deployment simple but lets you scale them independently.

## External services and credentials

Set these up in `.env` before coding. Add `.env.example` with placeholder values, never commit real keys. The app must fail to start if any required key is missing — implement strict config validation on boot.

**Infrastructure connections:**

- `DATABASE_URL` — Postgres connection string (with SSL in prod)
- `REDIS_URL` — Redis connection string. Use `REDIS_QUEUE_DB=0` and `REDIS_CACHE_DB=1` to separate logical DBs
- `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` — or R2 equivalents
- `SENTRY_DSN`

**Third-party APIs:**

- `GOOGLE_MAPS_API_KEY` — Places API (New), PageSpeed Insights, restricted by HTTP referrer for frontend and IP for backend
- `YELP_API_KEY` — optional, set `YELP_ENABLED=false` if not used
- `SERPAPI_KEY` — for keyword rank checks
- `ANTHROPIC_API_KEY` — for sentiment + narrative
- `RESEND_API_KEY` — for email delivery
- `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` — Cloudflare bot protection
- `HUBSPOT_API_KEY` (or equivalent) — CRM lead capture

**App-level config:**

- `APP_BASE_URL` — public URL of the frontend, e.g. `https://grader.yourdomain.com`
- `API_BASE_URL` — public URL of the API
- `NODE_ENV` — `development`, `staging`, `production`
- `LOG_LEVEL` — `debug`, `info`, `warn`, `error`

## Data model

Create migrations adding the tables below. All tables include `created_at` and `updated_at` (Prisma generates these by convention). The grader has **no multi-tenancy** — it is a public lead-gen tool, not a per-customer SaaS surface. Every scan is either anonymous (no email yet) or attributed to a captured lead email. There is no `tenant_id` and no RLS — keep the schema flat and simple.

Use Prisma migrations. Run `prisma migrate dev` locally and `prisma migrate deploy` in CI.

### `scans`

| column | type | notes |
|---|---|---|
| id | uuid pk | |
| place_id | text not null | Google Place ID, indexed |
| status | text not null | `pending`, `running`, `completed`, `failed`, `partial` |
| submitted_by_email | text nullable | captured for lead-gen |
| submitted_by_ip | inet | for rate limiting |
| score_version | text not null | e.g. `v1.0` — bump when scoring changes |
| overall_score | int nullable | 0-100 |
| gbp_score | int nullable | 0-100 |
| reviews_score | int nullable | 0-100 |
| seo_score | int nullable | 0-100 |
| ordering_score | int nullable | 0-100 |
| share_slug | text unique | e.g. `sushi-addicts-coimbatore-a7f3` |
| started_at | timestamptz nullable | |
| completed_at | timestamptz nullable | |
| narrative_md | text nullable | LLM-generated executive summary |

Index on `place_id, created_at desc` for cache lookups. Index on `share_slug`.

### `scan_analyzer_runs`

| column | type | notes |
|---|---|---|
| id | uuid pk | |
| scan_id | uuid fk → scans | |
| analyzer | text | `gbp`, `reviews`, `competitors`, `website`, `seo`, `ordering` |
| status | text | `pending`, `running`, `completed`, `failed`, `timeout` |
| started_at | timestamptz | |
| completed_at | timestamptz | |
| error_message | text nullable | |
| raw_payload | jsonb nullable | analyzer-specific result; respects per-source TTL |
| cost_usd_cents | int | API cost incurred — track per run |

Unique index on `(scan_id, analyzer)`.

### `scan_findings`

| column | type | notes |
|---|---|---|
| id | uuid pk | |
| scan_id | uuid fk → scans | |
| severity | text | `critical`, `warning`, `info` |
| category | text | `gbp`, `reviews`, `seo`, `ordering` |
| code | text | stable enum, e.g. `GBP_MISSING_HOURS` |
| title | text | display title |
| recommendation | text | what to do about it |
| estimated_impact_usd_monthly | int nullable | for the "you're losing $X" line |

### `scan_competitors`

| column | type | notes |
|---|---|---|
| id | uuid pk | |
| scan_id | uuid fk → scans | |
| place_id | text | competitor's place_id |
| name | text | |
| rating | numeric(2,1) nullable | |
| review_count | int nullable | |
| distance_meters | int | from target |
| has_direct_ordering | boolean nullable | inferred from their website |
| gbp_completeness_score | int nullable | 0-100 |

### `place_cache`

| column | type | notes |
|---|---|---|
| place_id | text pk | |
| source | text pk | `google` or `yelp` (composite PK with place_id) |
| payload | jsonb | |
| fetched_at | timestamptz | |
| expires_at | timestamptz | enforced by query layer |

### `pagespeed_cache`

| column | type | notes |
|---|---|---|
| url_hash | text pk | sha256 of normalized URL |
| url | text | |
| payload | jsonb | |
| fetched_at | timestamptz | |
| expires_at | timestamptz | 7-day TTL |

## Repository layout

This is a fresh repo. Use a pnpm workspace with two apps and a shared package:

```
restaurant-grader/
  apps/
    api/                            # NestJS backend (HTTP + workers)
      src/
        main.ts                     # HTTP server entrypoint
        worker.ts                   # BullMQ worker entrypoint
        app.module.ts
        config/                     # env validation, typed config service
        common/                     # filters, interceptors, guards, logger
        db/                         # Prisma client wrapper
        queue/                      # BullMQ setup, queue registration
        modules/
          resolver/                 # Places Text Search + disambiguation
          scans/                    # scan lifecycle, state machine
          analyzers/                # the six analyzers
            gbp/
            reviews/
            competitors/
            website/
            seo/
            ordering/
            base.analyzer.ts        # shared interface, retry, timeout
          aggregator/               # combines analyzer outputs, scoring
          scoring/                  # pure functions, deterministic, versioned
          narrative/                # LLM calls for executive summary
          findings/                 # deterministic rule definitions
          clients/                  # external API wrappers
            google-places.client.ts
            pagespeed.client.ts
            serpapi.client.ts
            yelp.client.ts
            anthropic.client.ts
          leads/                    # email capture, CRM upsert
          email/                    # Resend integration, templates
          health/                   # /health, /ready endpoints
        __tests__/
      prisma/
        schema.prisma
        migrations/
      Dockerfile
      package.json
    web/                            # Next.js frontend
      app/
        page.tsx                    # landing + scan submission form
        r/[slug]/page.tsx           # public report page (server-rendered)
        scans/[id]/live/page.tsx    # progressive reveal during scan
      components/
      lib/
      Dockerfile
      package.json
  packages/
    shared/                         # types shared between api and web
      src/
        scan.types.ts
        finding.types.ts
        scoring.types.ts
      package.json
  .github/
    workflows/
      ci.yml
      deploy.yml
  docker-compose.yml                # local Postgres + Redis for dev
  pnpm-workspace.yaml
  package.json
  README.md
  plan.md
  programmer.md
```

The API container runs `node dist/main.js` for the HTTP server or `node dist/worker.js` for the worker — same image, different command. Deploy them as two separate services in your container platform so they scale independently.

## API endpoints

All under `/api/grader/`:

- `POST /resolve` — body `{ query, city, turnstileToken }` → returns array of candidate places. Validates Turnstile. Rate-limited per IP at 10/minute.
- `POST /scans` — body `{ placeId, email, turnstileToken }` → creates scan, enqueues job, returns `{ scanId, shareSlug }`. Email optional but capture-encouraged.
- `GET /scans/:id` — returns scan + analyzer run statuses + findings (if completed). Public, no auth — but rate-limit by IP.
- `GET /scans/:id/stream` — SSE stream of scan progress events. Connection closes when scan reaches a terminal state.
- `GET /r/:slug` — Next.js page that server-renders the public report.

Webhooks out:

- On scan completion, fire `scan.completed` event → background job → upsert to CRM (HubSpot contact + note with report URL).

## Implementation phases

Build in this order. Each phase ends with a working, mergeable PR. Phase 0 is provisioning — most of it is clicking, not coding — but the project does not start until it's done.

### Phase 0 — Infrastructure provisioning (0.5-1 day)

Done by a human, not Claude Code. Output is a list of working URLs and credentials in a password manager. No code yet.

1. Create the GitHub repo. Set up branch protection on `main` requiring PR + CI passing.
2. Provision **Postgres**: pick one of Neon / Supabase / Railway / AWS RDS. Create `grader_dev` and `grader_prod` databases. Save connection strings.
3. Provision **Redis**: pick one of Upstash / Railway / AWS ElastiCache. Save connection string.
4. Provision **object storage**: Cloudflare R2 bucket or AWS S3 bucket for OG images and report PDFs. Save access keys.
5. Create the **Google Cloud project**, enable Places API (New) + PageSpeed Insights, create two restricted API keys (server IP-restricted, browser referrer-restricted), set a $50/day quota cap.
6. Create accounts and grab keys: Anthropic, SerpAPI, Resend (verify sending domain), Cloudflare Turnstile, HubSpot.
7. Sentry project created. DSN saved.
8. Container hosting account ready (Fly.io / Railway / AWS ECS). DNS for `grader.yourdomain.com` and `api.grader.yourdomain.com` pointed at it.
9. All keys stored in a shared password manager and a project `.env.local` file (gitignored). Nothing committed yet.

### Phase 1 — Project bootstrap (1-2 days)

This phase produces a deployable empty app. No business logic yet. The deliverable is: API serves `/health`, worker process boots and connects to Redis, frontend renders a placeholder, all three deploy from CI.

1. Initialize pnpm workspace per the repo layout above. Set up `apps/api`, `apps/web`, and `packages/shared`.
2. Bootstrap `apps/api` with NestJS CLI. Add Prisma, BullMQ, Sentry, Pino logger, class-validator. Configure strict TS, ESLint, Prettier.
3. Write the Prisma schema for all six tables. Run `prisma migrate dev` against the local Postgres. Generate the client.
4. Implement the config module with Zod-validated env loading. App must throw on boot if any required key is missing.
5. Implement two entrypoints in the API:
   - `main.ts` — HTTP server with `/health` (liveness) and `/ready` (DB + Redis ping) endpoints
   - `worker.ts` — BullMQ worker process that registers an empty `scan-orchestrator` queue and logs "ready"
6. Create skeletons for all six analyzer modules with method signatures only. Each returns `throw new NotImplementedException()`. This gives Claude Code structural anchor points for later phases.
7. Build the `GoogleMapsClient` skeleton: base URL, field-mask helper, retry-with-backoff wrapper, typed errors (`RateLimitError`, `AuthError`, `NotFoundError`, `TransientError`). Add a unit test using `undici` MockAgent with a recorded fixture. No real API call yet.
8. Bootstrap `apps/web` with Next.js 14 App Router. Single landing page with a "scan your restaurant" form. The form does nothing on submit yet.
9. Write `docker-compose.yml` for local dev: Postgres 15, Redis 7. Document the local dev flow in README.
10. Write `Dockerfile`s for `apps/api` and `apps/web`. Multi-stage builds.
11. Set up GitHub Actions: `ci.yml` runs `pnpm install`, lint, typecheck, test, build. `deploy.yml` builds and pushes container images on tag.
12. Deploy to staging. Confirm `/health` returns 200 and the worker logs "ready". Confirm the Next.js app is reachable on the staging domain.

By the end of Phase 1, you have a deployed (empty) system you can iterate on without infrastructure surprises.

### Phase 2 — Resolver and scan lifecycle (1-2 days)

1. Implement `ResolverService.resolve(query, city)`:
   - Call Places Text Search with `textQuery: "${query} ${city}"` and `includedType: "restaurant"`.
   - Return top 5 results with `displayName`, `formattedAddress`, `photoUrl` (first photo), `placeId`.
   - Cache by `(query, city)` for 1 hour in Redis.
2. Implement `POST /resolve` and `POST /scans` endpoints with DTO validation.
3. Turnstile validation middleware. Reject if token missing or invalid. Allow a `BYPASS_TURNSTILE=true` env var for local dev only.
4. `ScanService.create()` writes `scans` row, fans out six jobs to BullMQ. Each job carries `{ scanId, placeId, analyzer }`.
5. SSE controller that subscribes to a Redis pub/sub channel `scan:${scanId}` and forwards events to the client.
6. End-to-end test: submit scan → all six analyzers no-op succeed → scan completes.

### Phase 3 — GBP analyzer (2 days)

This is the foundation. Get this right, the others are mechanical.

1. Implement `GBPAnalyzer.run(scanId, placeId)`:
   - Call Places Details (New) with field mask:
     ```
     id,displayName,formattedAddress,location,regularOpeningHours,
     photos,rating,userRatingCount,websiteUri,nationalPhoneNumber,
     priceLevel,editorialSummary,primaryType,servesBreakfast,
     servesLunch,servesDinner,reservable,delivery,takeout,dineIn,
     businessStatus
     ```
   - Cost-track: log the SKU tier used and increment `cost_usd_cents` on the analyzer run row.
   - Cache the raw payload in `place_cache` with `expires_at = now + 24h` (Google ToS).
   - Run findings rules from `findings.rules.ts`:
     - `GBP_NO_PHOTOS` (critical) — 0 photos
     - `GBP_FEW_PHOTOS` (warning) — fewer than 10
     - `GBP_NO_HOURS` (critical) — `regularOpeningHours` missing
     - `GBP_NO_WEBSITE` (critical) — no website URI
     - `GBP_NO_PHONE` (warning)
     - `GBP_NO_DESCRIPTION` (info) — no editorial summary
     - `GBP_ATTRIBUTES_INCOMPLETE` (info) — missing dine-in/delivery/takeout flags
   - Compute `gbp_score` 0-100 using weights from `scoring.weights.ts`.
   - Write findings, update analyzer run, publish SSE event.
2. Unit tests for each finding rule using fixture payloads (complete restaurant, no-photos restaurant, no-website restaurant, etc).
3. Integration test against a real `place_id` (use a test account, not production key, and skip in CI unless `RUN_INTEGRATION=1`).

### Phase 4 — Competitors and reviews analyzers (2 days)

1. `CompetitorsAnalyzer`:
   - Read the target's `location` and `primaryType` from the cached GBP payload.
   - Call Places Nearby Search (New): `locationRestriction.circle.center = target.location`, `radius = 3000`, `includedPrimaryTypes = [target.primaryType]`, `maxResultCount = 20`.
   - For each, fetch Details with a minimal field mask (`id, displayName, rating, userRatingCount, location, websiteUri`).
   - Cache competitor set in Redis keyed by `geohash6:primaryType` for 30 days.
   - Write `scan_competitors` rows.
2. `ReviewsAnalyzer`:
   - The Places Details call from Phase 3 returns up to 5 reviews — use them.
   - Optional: hit Yelp Fusion `/businesses/search` to match by name + coords, then `/businesses/{id}/reviews`. Behind `YELP_ENABLED` flag.
   - Call Claude Haiku to classify sentiment of each review: `{positive, neutral, negative}` + a one-sentence theme. Batch reviews into a single prompt to save tokens.
   - Compute findings:
     - `REVIEWS_LOW_RATING` (critical) — below competitor median by 0.3+ stars
     - `REVIEWS_LOW_VELOCITY` (warning) — fewer than 5 reviews in last 90 days
     - `REVIEWS_UNANSWERED_NEGATIVE` (warning) — any 1-2 star review without owner response
     - `REVIEWS_BELOW_PEER_COUNT` (info) — review count below 50% of competitor median
   - Compute `reviews_score`.

### Phase 5 — Website, SEO, ordering analyzers (3 days)

1. `WebsiteAnalyzer`:
   - Read `websiteUri` from GBP payload. If missing, set score to 0 and emit `WEBSITE_MISSING` (critical).
   - Use Playwright to load the page on a mobile viewport (375x812). Wait for network idle, capture HTML.
   - Parse with `cheerio`. Extract: title, meta description, viewport tag, all `<script type="application/ld+json">` blocks, all `<a href>` values, all images and their alt text.
   - Findings:
     - `WEBSITE_NO_HTTPS`, `WEBSITE_NO_MOBILE_VIEWPORT`, `WEBSITE_NO_TITLE`, `WEBSITE_NO_META_DESC`, `WEBSITE_NO_SCHEMA_MARKUP`, `WEBSITE_MENU_AS_IMAGE` (if menu page only contains images, no text)
2. `SEOAnalyzer`:
   - Call PageSpeed Insights API for the website with `strategy=mobile`. Parse LCP, CLS, INP, performance score.
   - Cache by URL hash for 7 days.
   - Call SerpAPI for three queries: `"{cuisine} near {city}"`, `"best {cuisine} {city}"`, `"{restaurant name}"`. Check if the restaurant's domain appears in top 10.
   - Findings:
     - `SEO_SLOW_LCP` (critical) — LCP > 4s
     - `SEO_POOR_CLS` (warning) — CLS > 0.25
     - `SEO_NOT_RANKING_BRAND` (critical) — own name not in top 3
     - `SEO_NOT_RANKING_CATEGORY` (warning) — not in top 10 for category query
3. `OrderingAnalyzer`:
   - From the HTML captured by `WebsiteAnalyzer` (share via the scan context, don't re-crawl), regex-match third-party domains: `doordash.com`, `ubereats.com`, `grubhub.com`, `seamless.com`, `chownow.com`, `toasttab.com`, `square.site/order`.
   - Detect first-party order button by scanning anchors with text matching `/order\s*(online|now|direct)/i` pointing to the same domain.
   - For competitors (use `scan_competitors`), do a lightweight HEAD-and-homepage fetch (no Playwright, just fetch + cheerio) to set `has_direct_ordering`. Cap at 10 competitors to keep cost down.
   - Findings:
     - `ORDERING_THIRD_PARTY_ONLY` (critical) — only third-party links, no direct. Include estimated monthly loss: `estimated_monthly_orders * avg_order_value * 0.30`. Get those numbers from the GBP review count + price level as a proxy.
     - `ORDERING_NO_APP` (info) — no app store links found
     - `ORDERING_COMPETITORS_AHEAD` (warning) — >50% of competitors have direct ordering and the target doesn't

### Phase 6 — Aggregator, scoring, narrative (1-2 days)

1. `AggregatorService.aggregate(scanId)`:
   - Triggered when all six analyzer runs reach a terminal state, or when the 90s timeout fires.
   - Read all findings, compute weighted overall score.
   - Call `NarrativeService.generate()` — Claude Sonnet prompt that takes the scan summary and produces a 2-paragraph executive summary in plain English, plus a punchy headline.
   - Update `scans` row with scores, narrative, `completed_at`, status.
   - Generate `share_slug` from restaurant name + city + 4-char random.
   - Publish final SSE event.
   - Enqueue CRM upsert + email send jobs.
2. `ScoringService` — pure functions, fully unit-tested, deterministic. Given the same inputs, must always produce the same scores. Version the algorithm in `scoring.weights.ts` and write the version to every scan.

### Phase 7 — Frontend report page (2-3 days)

Next.js page at `/r/[slug]`:

1. Server-rendered. Fetch scan by slug. If not found, 404. If pending, redirect to a live view at `/scans/[id]/live` that subscribes to SSE.
2. Layout: hero with overall grade (A-F), restaurant name, city, scan date. Four section cards (GBP, Reviews, SEO, Ordering) each with a 0-100 score, top 3 findings, expandable detail. Competitor comparison table. Estimated monthly revenue loss. Demo-booking CTA at the bottom.
3. OG card image generated via `@vercel/og` from the scan data — restaurant name + grade + competitor comparison snippet.
4. Robots-allow this page. It's SEO-valuable on its own — restaurant owners googling their own name will find their grade.
5. The progressive-reveal experience on `/scans/[id]/live`: show analyzers completing one by one, holding the overall grade until the end. This is the conversion lever; don't skip it.

### Phase 8 — Lead capture, email, CRM (1 day)

1. Email submission on the report page → write to `scans.submitted_by_email`, fire HubSpot upsert (or whichever CRM), enqueue Resend send.
2. Resend template: "Here's your Restaurant Grader report" with link, top 3 issues inline, and a calendar booking link.
3. Drip campaign: day 1 send, day 3 follow-up, day 7 case study, day 14 "ready to fix this?" — implement as a simple cron-driven `LeadDripWorker` that reads scans where `submitted_by_email` is set and `drip_step` < N.

### Phase 9 — Hardening (1-2 days)

1. Cost tracking dashboard: a simple `/admin/grader/costs` page showing daily API spend per provider per scan. Build it because you will need it within a month.
2. Rate limiting per IP via Redis token buckets: 10 resolves/min, 3 scans/min, 30 scan status reads/min.
3. Per-analyzer timeouts (45s each) and circuit breakers (if 10 consecutive Google Places calls fail, pause the queue for 1 minute and alert).
4. Graceful degradation: any analyzer can fail individually and the scan still completes with `status = partial`. The report shows "couldn't analyze X" rather than failing entirely.
5. Sentry context: every analyzer wraps its run in a Sentry transaction with `scan_id` and `analyzer` tags.
6. Load test: simulate 100 concurrent scans, verify worker pool handles it, verify external API rate limits hold.

## Testing strategy

- Unit tests for every rule in `findings.rules.ts` using fixture payloads. These are pure functions and easy to test.
- Unit tests for `ScoringService` with at least 10 scenarios (perfect restaurant, terrible restaurant, edge cases).
- Integration tests for each API client using `nock` or `undici` MockAgent to record real responses once and replay.
- End-to-end test against a real `place_id` gated by `RUN_INTEGRATION=1`. Use a real test restaurant in a known city.
- Snapshot tests for the LLM narrative prompt structure (not the output — that varies). Just verify the prompt assembly is stable.

## Performance and cost budget

- Scan p95 duration: under 60 seconds. p99: under 90 seconds.
- Cost per scan: under $0.15 with cold cache, under $0.03 with warm competitor cache. Track and alert if monthly cost per scan exceeds $0.10 on a 7-day rolling average.
- Cache hit rate target: 60%+ for `place_cache`, 80%+ for `competitors` set, 50%+ for `pagespeed_cache`.

## Out of scope explicitly

- Multi-language support beyond English (add later via the LLM narrative).
- PDF report generation (offer as a "we'll email you" feature only — generate on demand if a user requests).
- Historical scan comparison ("your score went from C to B"). Add in v2.
- Authentication on the grader. It's a public lead tool by design.
- A "fix it for me" automated workflow. The CTA is "book a demo" — humans take it from there.

## Definition of done

A user types "Sushi Addicts" + "Coimbatore", picks the right place from a list, and within 90 seconds sees a shareable report with four scored sections, a competitor comparison, specific findings with recommendations, a credible monthly-revenue-loss estimate, and a working demo-booking CTA. The scan email reliably reaches their inbox. The lead lands in the CRM with the report URL attached. The whole system costs less than $0.15 per scan in external APIs. Every analyzer can fail independently without breaking the whole report.

When all of the above is true on staging with real Google Places traffic for one week, ship it.
