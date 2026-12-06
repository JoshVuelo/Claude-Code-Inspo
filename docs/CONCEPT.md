# Swipe Inspo: first concept

> **Decisions (2026-12-06):** single user, PWA, English + German content, focus on things to build with Claude Code, "keep" saves to the in-app library only, zero cost. Stack changed to **Cloudflare Workers + D1 + Cron** (Netlify/Supabase quotas exhausted). No paid AI: tagging and ranking are heuristic. See README for what was built.

A personal "Tinder for coding ideas". A scheduled job pulls fresh project ideas, repos and discussions from developer platforms, an AI step turns each into a short idea card, and you swipe right to keep or left to discard. Your swipes train the ranking so the feed gets more "you" over time.

## Core loop

1. **Ingest** (every 3 to 6 hours): fetch new items from each source.
2. **Normalize + enrich**: dedupe by URL, then Claude Haiku writes a 1-line pitch, a "why it's interesting", difficulty (S/M/L), tags (language, domain), and a "build it in a weekend?" flag.
3. **Rank**: score = freshness + source popularity + your tag affinity (learned from swipes). Hide anything already swiped.
4. **Swipe**: card stack on phone. Right = keep, left = discard, up = "build this" (top priority), tap = open source.
5. **Library**: kept ideas, filter by tag/difficulty, add notes, mark "started/done", export (Markdown, GitHub issue).

## Sources (v1)

| Source | How | Auth | Notes |
|---|---|---|---|
| Reddit (r/SideProject, r/programming, r/webdev, r/learnprogramming, r/AppIdeas, r/ClaudeAI…) | OAuth API, "script" app | Client ID/secret | Free tier is rate limited and non-commercial; fine for personal use |
| GitHub | REST: trending-like search (`created:>7d sort:stars`), topics, "good first issue" | Fine-grained token (read-only public) | |
| Hacker News | Official Firebase API + Algolia (Show HN, Ask HN) | None | |
| dev.to | Public articles API by tag | None (key optional) | |
| Lobsters | `/hottest.json` | None | |
| Product Hunt (v2) | GraphQL | Developer token | Optional |
| Claude Code / AI tooling | GitHub search for `claude-code`, MCP servers, skills repos | Same GitHub token | Fits this project's name |

API terms and limits are from memory and need a quick check before building (flagged assumption).

## Recommended stack (uses what you already have connected)

- **Frontend**: Next.js (App Router) + Tailwind + Framer Motion for swipe gestures, shipped as an installable **PWA** (works on iPhone/Android home screen, no app store).
- **Hosting + cron**: **Netlify** (connector available): site + Scheduled Functions for ingestion.
- **Data + auth**: **Supabase** (connector available): Postgres tables `items`, `swipes`, `tag_affinity`, `notes`; magic-link auth locked to your email; row-level security on.
- **AI**: Anthropic API, Claude Haiku 5.5 for enrichment (cheap, batchable). Optional Sonnet 5.5 weekly "digest: 3 ideas to build this weekend".
- **Alternative**: Cloudflare Workers + D1 + Cron Triggers (connector present but marked deprecated, so not recommended).

## How your installed skills/connectors help

- **Supabase connector**: create project, apply migrations, generate TS types, check advisors (security/perf) without you.
- **Netlify connector**: create site, set env vars, deploy, read deploy logs.
- **claude-api skill**: correct model IDs, prompt caching and batch API for cheap enrichment.
- **run skill + built-in browser**: launch the app and test swipes end to end with screenshots.
- **code-review / security-review / simplify**: gate every PR (secrets, RLS, injection from scraped content).
- **dataviz skill**: a small "taste profile" screen (what you keep by tag/source).
- Not useful here: ffmpeg, watch-video, caveman.

## Build-to-deploy to-dos (I do all of these once questions are answered)

1. Scaffold Next.js + Tailwind + PWA manifest, CI (lint, typecheck, tests) on GitHub Actions.
2. Supabase: project, schema + RLS migrations, auth locked to your email.
3. Source adapters (one module per source, shared `Item` type) with unit tests on recorded fixtures.
4. Enrichment pipeline with Claude Haiku (batched, cached, cost cap per run), prompt-injection safe (scraped text treated as data, JSON output validated).
5. Ranking: freshness/popularity score + tag affinity updated on each swipe.
6. Swipe UI: card stack, gestures + keyboard (←/→/↑), undo last swipe, offline queue.
7. Library: filters, notes, status, export to Markdown / GitHub issue.
8. Netlify site, env vars, scheduled ingestion function, first deploy.
9. End-to-end test in a browser (run skill), security review, fix findings.
10. Seed run, check costs/limits, hand you the URL + "add to home screen" step.

## Questions (blocking for a hands-off build)

1. **Who uses it?** Just you (recommended: simplest auth, fine under Reddit's free tier) or public?
2. **Format**: installable PWA (recommended) or native iOS/Android?
3. **Interests**: which languages, domains and subreddits should seed the feed? Any to exclude?
4. **What "keep" should do**: just save to a library, or also push to GitHub issues / Notion / a repo?
5. **AI cost**: OK with an Anthropic API key at roughly a few dollars a month (estimate, Haiku)?
6. **Accounts/keys only you can create**: Reddit app (client ID/secret), GitHub fine-grained token, Anthropic API key, and confirmation I may create a free Supabase project and Netlify site on your accounts.
7. **Domain**: default `*.netlify.app` fine, or a custom domain?
