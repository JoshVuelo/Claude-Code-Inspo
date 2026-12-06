# Swipe Inspo

Swipe through fresh coding ideas you could build with Claude Code. Right = keep, left = discard, up = "build this". Kept ideas land in a library with notes and status. Your swipes tune the ranking.

Runs entirely on the Cloudflare free plan: one Worker (API + static PWA) and one D1 database. No paid APIs.

## Sources

Hacker News (Show HN, "claude code", "i built"), GitHub (new repos: `claude-code`, `mcp-server`, agents, self-hosted automation) and Reddit (EN: ClaudeAI, SideProject, SaaS, automation, n8n, selfhosted…; DE: de_EDV, Finanzen, selbststaendig, programmieren). News sources (dev.to, Lobsters, RSS) are off; flip them back on in `src/config.ts` (`ENABLED_SOURCES`). Items scoring under `MIN_RELEVANCE` are dropped.

An hourly cron ingests one source per run (rotation), so each source refreshes every 6 hours and each run stays inside free-plan limits. "Fetch new ideas now" on the empty screen pulls all sources on demand.

Every item gets heuristic tags, a language (EN/DE) and a 0–1 "buildability" score (`src/enrich.ts`). Ranking (`src/rank.ts`) mixes buildability, popularity, freshness and your learned affinity for tags, sources and language.

## Deploy (one-time setup, ~5 minutes)

1. **Cloudflare API token**: Cloudflare dashboard → My Profile → API Tokens → Create Token → template **Edit Cloudflare Workers** → add permission **Account · D1 · Edit** → Create. Copy the token.
2. **Account ID**: Cloudflare dashboard → Workers & Pages → right sidebar "Account ID".
3. **GitHub repo secrets** (Settings → Secrets and variables → Actions → New repository secret):
   - `CLOUDFLARE_API_TOKEN`: the token from step 1
   - `CLOUDFLARE_ACCOUNT_ID`: the ID from step 2
   - `APP_PASSWORD`: the password you'll use to unlock the app
   - `INSPO_GITHUB_TOKEN` (optional, recommended): a fine-grained GitHub token with **no** permissions (public read only). Without it GitHub search shares Cloudflare's IP rate limit and may fail.
4. Merge to `main` (or run the **Deploy to Cloudflare** workflow manually). The workflow tests, applies D1 migrations, deploys and sets the secrets.
5. Open `https://swipe-inspo.<your-subdomain>.workers.dev`, unlock, tap **Fetch new ideas now**, then Share → **Add to Home Screen**.

Verify: the **Taste** tab lists the last fetch runs with item counts per source.

## Local development

```bash
npm install
echo 'APP_PASSWORD=localtest' > .dev.vars
npm run migrate:local
npx wrangler d1 execute swipe-inspo-db --local --file scripts/seed-local.sql   # sample cards
npm run dev        # http://localhost:8787
npm test && npm run typecheck
```

Keyboard: ← discard, → keep, ↑ build this, Backspace undo, Enter open.
