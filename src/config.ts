// Edit these lists to change what the feed pulls in.

// News-style sources (dev.to, Lobsters, RSS) are disabled on purpose: the feed is for things to build.
// Their adapters still exist; add a name here to re-enable one.
export const ENABLED_SOURCES = ["hackernews", "github", "reddit"] as const;

// Items scoring below this "buildability" (0..1) are dropped at ingest and hidden in the feed.
export const MIN_RELEVANCE = 0.5;

export const REDDIT_SUBS: { sub: string; lang: "en" | "de" }[] = [
  { sub: "ClaudeAI", lang: "en" },
  { sub: "ClaudeCode", lang: "en" },
  { sub: "SideProject", lang: "en" },
  { sub: "AppIdeas", lang: "en" },
  { sub: "SaaS", lang: "en" },
  { sub: "microsaas", lang: "en" },
  { sub: "indiehackers", lang: "en" },
  { sub: "automation", lang: "en" },
  { sub: "n8n", lang: "en" },
  { sub: "selfhosted", lang: "en" },
  { sub: "homeautomation", lang: "en" },
  { sub: "de_EDV", lang: "de" },
  { sub: "Finanzen", lang: "de" },
  { sub: "selbststaendig", lang: "de" },
  { sub: "programmieren", lang: "de" },
];

export const GITHUB_QUERIES: string[] = [
  "topic:claude-code",
  "topic:mcp-server",
  "topic:ai-agents stars:>20",
  "claude in:name,description stars:>10",
  "self-hosted automation in:description stars:>30",
];

export const DEVTO_TAGS: string[] = ["showdev", "sideprojects", "claude", "ai", "opensource", "webdev"];

export const HN_QUERIES: { query: string; tags: string }[] = [
  { query: "", tags: "show_hn" },
  { query: "claude code", tags: "story" },
  { query: "i built", tags: "story" },
];

export const RSS_FEEDS: { name: string; url: string; lang: "en" | "de"; popularity: number }[] = [
  { name: "heise developer", url: "https://www.heise.de/developer/rss/news-atom.xml", lang: "de", popularity: 20 },
  { name: "golem", url: "https://rss.golem.de/rss.php?feed=ATOM1.0", lang: "de", popularity: 15 },
  { name: "t3n", url: "https://t3n.de/rss.xml", lang: "de", popularity: 15 },
  { name: "Simon Willison", url: "https://simonwillison.net/atom/everything/", lang: "en", popularity: 30 },
];

export const MAX_AGE_DAYS = 14; // ignore items older than this when ingesting
export const RETENTION_DAYS = 45; // delete unswiped items older than this
