# Programmer's Guide — Building the Restaurant Grader with Claude Code

This is your playbook. `plan.md` is what Claude Code reads. This document is what *you* do — the decisions, setup, prompts, and review checkpoints that only a human can handle. Read this top to bottom once before you start.

## What Claude Code will and won't do

Claude Code is excellent at writing the boring 80% — boilerplate, migrations, DTOs, test scaffolding, glue code between APIs. It's mediocre at the 20% that matters most: choosing the right architecture trade-offs, catching subtle bugs in async code, calibrating LLM prompts, and making product judgment calls.

Your job is the 20%. Specifically:

- Set up accounts, API keys, billing limits before any code runs
- Make architectural decisions when Claude Code asks (and even when it doesn't)
- Review every PR for security, cost, and ToS compliance
- Test against real external APIs — Claude can't do this from its sandbox
- Tune scoring weights, prompts, and conversion copy by iterating on real data

If you treat Claude Code as a senior dev who can ship features on autopilot, this project will fail. Treat it as a fast, tireless junior who needs clear instructions, frequent code review, and a senior making the calls.

## Before you write a single prompt

Do all of this first. None of it is code. All of it matters more than code.

### Accounts and API keys (half a day)

Create accounts and grab keys for each service. Don't put them in `.env` yet — just have them ready in a password manager.

1. **Google Cloud project** for Maps Platform. Enable Places API (New), PageSpeed Insights API, Maps JavaScript API. Create one API key for the backend (restricted by server IP) and one for the frontend (restricted by HTTP referrer). Critical: set a daily quota of $50/day to start. You will blow through this if there's a bug; cap it before you write code.
2. **SerpAPI** account. $75/month starter is fine for development. Save the key.
3. **Anthropic** API key for Claude. Set a $50/month soft cap in the console.
4. **Resend** account. Add your sending domain and complete DNS verification — this takes 30 minutes and you'll forget if you don't do it now.
5. **Cloudflare Turnstile** — create a site, save site key and secret key.
6. **HubSpot** (or your CRM). Create a private app with `crm.objects.contacts.read/write` scopes. Save the access token.
7. **Yelp Fusion** if you're going to use it — submit the developer access request. Approval takes 1-3 days.

### Budget caps everywhere

This is the single most important thing on this page. The grader is a public endpoint that costs money per request. A bot finding it will cost you four-figure dollars in a weekend if you don't cap things.

- Google Cloud: daily quota on Places API and PageSpeed
- Anthropic: monthly soft limit
- SerpAPI: monthly plan cap
- Cloudflare Turnstile: enforced from day one in dev, not added later

### Decisions to make now

Claude Code will ask about these. Write your answers down before you start so you don't waste a session deliberating.

- **Geography for v1**: pick one country. The scoring weights, competitor density assumptions, and even the keyword formats differ. US? India? Pick one.
- **Cuisine taxonomy**: Google's `primaryType` is decent but coarse. Decide whether `pizza_restaurant` and `italian_restaurant` are competitors of each other or not. Wrong answer breaks the competitor benchmark.
- **What counts as "online ordering"**: only your own platform? Any direct-to-restaurant solution? This affects how the Ordering analyzer flags competitors.
- **Email-gate the report or not**: Owner.com makes you submit email before seeing the score. More leads, slightly worse word-of-mouth. Recommended: show the headline grade, gate the detail behind email.
- **Free for everyone or rate-limited per email**: A free unlimited tool gets abused. Recommended: 3 scans per email per day, more for authenticated tenant accounts.

### Decide on your project structure

Open the existing codebase. Find:

- Where modules live (e.g. `src/modules/`)
- The existing tenant model and RLS pattern
- How background workers are wired (existing BullMQ setup or not?)
- How Sentry/observability is configured
- How `.env` is loaded and validated

Write a 5-line summary at the top of your first Claude Code session. Don't make Claude guess this — it will guess wrong half the time.

## How to work with Claude Code, phase by phase

The `plan.md` is organized into 9 phases. Each phase should be one Claude Code session ending in one PR. Resist the urge to do two phases in one session — context bloats, quality drops, you stop reviewing carefully.

### Universal workflow per phase

1. Read the relevant section of `plan.md` yourself first. If anything is unclear or wrong for your codebase, edit `plan.md` before involving Claude Code.
2. Start a fresh Claude Code session. First message: "Read plan.md and programmer.md. We're working on Phase N. Before writing code, summarize what you're going to do in 10 bullets and flag anything ambiguous."
3. Review the plan. Push back on anything that looks wrong. Approve when you're satisfied.
4. Let Claude Code work. Watch the tool calls — if you see it about to do something risky (deleting files, running migrations against the wrong database, committing secrets), interrupt.
5. When it claims done, run the tests yourself. Don't trust "all tests pass" — run them.
6. Review the diff line by line. Yes, all of it. This is the most important step.
7. Iterate on issues. When done, commit and open a PR. Squash-merge.
8. Close the Claude Code session. Don't carry context across phases — start fresh next time.

### Phase 1: Foundations

**Your job before starting:** confirm the database connection, confirm BullMQ exists or decide to add it, prepare `.env` with all keys.

**Prompt template:**
> "We're starting Phase 1 of plan.md. The existing codebase uses [framework, ORM, queue]. The tenant model is in [path]. Generate the migration for the 6 grader tables, the module skeleton, the empty controllers, and the BullMQ queue setup. Don't implement any business logic yet. Don't run the migration — just generate it and let me review."

**Review checklist:**
- Migration uses the same conventions as existing migrations (naming, snake_case vs camelCase, FK on-delete behavior)
- RLS policies are present and correct for tenant-scoped tables
- Indexes match what `plan.md` specifies
- `.env.example` updated, real `.env` is gitignored
- Config validation fails loudly on missing keys
- No secrets in code

**Manual step after:** run the migration on your dev DB. Verify tables exist. Open psql and sanity-check the RLS policies by trying to read across tenants — should fail.

### Phase 2: Resolver and scan lifecycle

**Your job before:** test the Google Places Text Search manually using curl or Postman with your API key. Verify you get reasonable results for 3 sample restaurants in your target city. If results are bad, the rest of the project is built on sand.

**Prompt template:**
> "Phase 2 — resolver and scan endpoints. Implement ResolverService, ScanService, the POST /resolve and POST /scans endpoints, Turnstile validation, and the SSE controller. Write integration tests using a mocked Google Places client — I'll wire up the real one separately. Show me the SSE event schema you're proposing before implementing it."

**Review checklist:**
- Turnstile validation cannot be bypassed in production (only via env var in dev)
- Rate limiting on `/resolve` actually works — test it with a script
- SSE connections clean up on disconnect (Redis pub/sub subscribers don't leak)
- The scan creation is idempotent — submitting the same place_id twice within 5 minutes should return the existing scan
- Empty analyzer no-op path lets you complete a scan end-to-end before any real analyzers exist

**Manual step after:** run an end-to-end test in dev. Submit a scan, watch the SSE stream, verify it completes (with empty findings) and the share slug works.

### Phase 3: GBP analyzer

This is the high-leverage phase. The patterns you set here repeat across all six analyzers. Spend extra time on review.

**Your job before:** read the [Places API (New) field documentation](https://developers.google.com/maps/documentation/places/web-service/place-details) and the pricing page. Understand the difference between Basic, Pro, and Enterprise SKUs and which fields trigger which tier. The cost math depends on this.

**Prompt template:**
> "Phase 3 — GBP analyzer. Implement the Places Details client with the exact field mask in plan.md, the GBP analyzer that runs the rules and computes the score, and unit tests for every finding rule. Use fixture payloads in `__tests__/fixtures/gbp/` representing: complete, no-photos, no-website, no-hours, minimum-viable. Show me the scoring weights and thresholds before you bake them in — I want to tune those."

**Review checklist:**
- Field mask matches `plan.md` exactly. Adding a field can bump you a pricing tier
- Cost tracking writes to `scan_analyzer_runs.cost_usd_cents` correctly
- The `place_cache` TTL is enforced at the *read* layer, not just on write — a stale cache entry must not be returned past `expires_at`
- Findings are deterministic — same input always gives same output
- No LLM calls in this analyzer. Everything is rule-based
- Errors from Google API are categorized: rate-limit, auth-error, not-found, transient. Each handled differently

**Manual step after:** run the analyzer against 5 real restaurants you know well — your favorite local spot, a chain, a brand-new place with no photos, a perfect tourist restaurant, a dead/closed business. Does the score match your intuition? If not, tune the weights *before* moving on.

### Phase 4: Competitors and reviews analyzers

**Your job before:** decide your competitor radius (3km for dense cities, 8km for sprawl). Decide whether you batch the LLM sentiment calls or call per-review.

**Prompt template:**
> "Phase 4 — competitors + reviews. Two analyzers. For competitors: nearby search with primary type filter, cache by geohash6+type for 30 days, write to scan_competitors. For reviews: use the reviews already in the GBP payload, optional Yelp via feature flag, batch sentiment through Claude Haiku. Compute findings per plan.md. Show me the Haiku prompt before you wire it up."

**Review checklist:**
- The Haiku prompt is short and structured (JSON output, schema-validated)
- Sentiment results are cached on the review level — if the same review appears in a re-scan, don't pay again
- Yelp behind feature flag with graceful skip when disabled
- Competitor benchmarks handle the edge case of "you're the only restaurant of this type within radius" — score it as N/A, not 0

**Manual step after:** run on a restaurant you know has bad reviews vs one you know has great reviews. Sentiment should match reality. If it doesn't, the prompt needs work.

### Phase 5: Website, SEO, ordering analyzers

This is the most operationally complex phase. Playwright workers are heavier than HTTP clients and fail in more ways.

**Your job before:** decide where Playwright runs. Same container as workers? Separate Browserless service? On AWS Fargate this matters — Playwright + Chromium is ~1GB RAM minimum per worker.

**Prompt template:**
> "Phase 5 — three analyzers. Website (Playwright crawl + parse), SEO (PageSpeed + SerpAPI), Ordering (regex over the captured HTML from website analyzer). Important: website + ordering share state — the HTML is captured once and passed to both via the scan context. Don't double-crawl. Handle Playwright timeouts and crashes gracefully — a frozen Chrome should not block the whole worker."

**Review checklist:**
- Playwright has a hard timeout (30s) and the worker doesn't leak browser processes
- The User-Agent string is a real, identifiable string with a contact URL — not a fake Chrome string (that's bad practice and gets you ToS issues)
- `robots.txt` is respected for crawling
- PageSpeed cache hits actually hit — verify by running the same URL twice and watching the cost counter
- SerpAPI queries are minimal and shared across keyword checks where possible
- Third-party ordering domain list is in a config file so you can update without code changes

**Manual step after:** point it at 10 real restaurant websites. Hand-verify the findings. Hand-verify the third-party detection (it's the most embarrassing one to get wrong — flagging Owner.com customers as "third-party only" would be career-ending).

### Phase 6: Aggregator, scoring, narrative

**Your job before:** write 3 example narratives by hand for 3 different restaurant scores. This is your evaluation set for the LLM prompt.

**Prompt template:**
> "Phase 6 — aggregator + scoring + narrative. ScoringService is pure functions, fully unit tested. NarrativeService calls Claude Sonnet with the scan summary and returns a headline + 2-paragraph executive summary. Use my hand-written examples in `narrative-eval/` as few-shot examples in the prompt. Show me the prompt before you ship it."

**Review checklist:**
- Scoring is deterministic — run the same scan twice, scores are identical
- Scoring algorithm is versioned, every scan records its `score_version`
- Narrative prompt has clear constraints (length, tone, no hallucination of specifics)
- Narrative falls back to a template if the LLM call fails — never block the report on a copy generation
- The aggregator handles partial scans — some analyzers failed, others succeeded. Report still renders

**Manual step after:** generate narratives for 5 different scan results. Are they specific, honest, and persuasive? Do they hallucinate facts? Iterate on the prompt before scaling.

### Phase 7: Frontend report page

**Your job before:** sketch the report layout on paper. Decide on the 4-section card structure, the hero grade reveal, the CTA placement. You're not asking Claude Code to design — you're directing it.

**Prompt template:**
> "Phase 7 — Next.js report page at /r/[slug]. Server-rendered, OG card via @vercel/og, 4 section cards (GBP/Reviews/SEO/Ordering), competitor table, monthly loss estimate, demo CTA. Use the design system from [existing component library]. The progressive reveal experience at /scans/[id]/live shows analyzers completing one by one — see plan.md for the conversion logic."

**Review checklist:**
- Page is fully server-rendered. View-source shows the content. Otherwise SEO is broken.
- OG card actually generates and looks right in Slack/Twitter/LinkedIn preview
- Accessibility: real headings, proper contrast, keyboard navigation
- The conversion CTA fires the right analytics event
- Loading state on `/scans/[id]/live` is not janky — the reveal feels intentional, not "still loading..."

**Manual step after:** open the report on mobile, on a slow connection. Send it to a non-technical friend who owns a restaurant. Watch them use it.

### Phase 8: Lead capture, email, CRM

**Your job before:** write your drip campaign emails yourself. Don't outsource sales copy to an LLM on the first pass — your voice matters more than convenience here.

**Prompt template:**
> "Phase 8 — wire email capture to Resend + HubSpot. Use the templates in `emails/` for transactional and drip. Implement the LeadDripWorker as a daily cron. CRM upsert is idempotent on email address."

**Review checklist:**
- Unsubscribe link works and is honored everywhere
- CRM contacts are deduplicated correctly
- Drip can be paused per-contact when they book a demo
- All email sends are logged to a `email_deliveries` table for debugging

### Phase 9: Hardening

This is where most teams cut corners and get burned. Don't.

**Prompt template:**
> "Phase 9 — hardening. Build the /admin/grader/costs page, add per-IP rate limiting on all public endpoints, add per-analyzer circuit breakers, ensure graceful degradation to status=partial, add Sentry context to every analyzer. Also write a load test in k6 that simulates 100 concurrent scans against staging."

**Manual step after:** run the load test. Look at the cost dashboard. Look at Sentry. Look at your Google Cloud billing. Anything surprising? Fix it before launch.

## Reviewing Claude Code's work — the things it consistently gets wrong

These are patterns to look for in every PR.

1. **Over-engineering**: it'll propose a strategy pattern with three interfaces and a factory when you need one function. Push back.
2. **Missing error handling**: looks fine in the happy path, falls apart on a 429 or a network timeout. Manually inspect every external API call site.
3. **Test theater**: tests that don't actually test anything (mocking the function under test, asserting on the mock). Read every test, not just the count.
4. **Stale comments and TODOs**: Claude leaves TODOs that mean nothing or comments that contradict the code. Strip them.
5. **Inconsistency with the existing codebase**: it'll use a different naming convention, a different ORM pattern, a different DI style. Point this out explicitly in your prompts.
6. **Silent fallbacks**: an API call fails, it returns an empty array, no log. Insist on explicit error states.
7. **Cost-blind code**: doing 10 API calls when 1 batched call would do. Ask "how many API calls does this code make per scan?" on every PR.
8. **ToS-ignorant caching**: caching things Google says don't cache, or caching things forever that should refresh. Check every cache TTL against the source's ToS.

## Cost and quota monitoring — set up before phase 3

You'll be hitting real APIs from phase 3 onward. Without monitoring you'll find out about a runaway bug from a billing alert next month. Set up now:

- Google Cloud billing budget alert at 50%, 80%, 100% of monthly target
- Anthropic console: set the monthly soft cap to what you can afford to lose
- SerpAPI: subscribe to the lowest tier with overage alerts
- A daily report job that emails you `scan_count, total_cost_usd, avg_cost_per_scan, p95_duration_seconds` for the previous day

## When to stop using Claude Code

Some parts of this project need human hands on the keyboard:

- **Tuning scoring weights**: you'll iterate dozens of times based on real scan results. Each iteration is fast for a human, slow for an LLM session
- **Writing prospect-facing copy**: the narrative prompt, email templates, CTAs, finding recommendations
- **Decisions about ToS edge cases**: read the actual terms, don't ask an LLM to interpret them
- **Production debugging**: when something is broken in prod at 11 PM, log in directly. Don't paste error messages into Claude Code

## What "done" looks like for you

You have a feature in production that:

1. Runs end-to-end without manual intervention for a real restaurant in under 90 seconds
2. Costs less than $0.15 per scan with cold cache, less than $0.05 warm
3. Generates leads that your sales team can close
4. Doesn't get you rate-limited, banned, or sued
5. You understand every line of, because you reviewed it

Hit those five and you've used Claude Code well. Skip the review step and you've built a fragile black box that will haunt you on the day you most need it to work.

Now read `plan.md` and start phase 1.
