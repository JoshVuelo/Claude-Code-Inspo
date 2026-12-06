// Edit these lists to change what the feed pulls in.

export const REDDIT_SUBS: { sub: string; lang: "en" | "de" }[] = [
  { sub: "SideProject", lang: "en" },
  { sub: "ClaudeAI", lang: "en" },
  { sub: "ClaudeCode", lang: "en" },
  { sub: "AppIdeas", lang: "en" },
  { sub: "selfhosted", lang: "en" },
  { sub: "webdev", lang: "en" },
  { sub: "LocalLLaMA", lang: "en" },
  { sub: "de_EDV", lang: "de" },
  { sub: "informatik", lang: "de" },
];

export const GITHUB_QUERIES: string[] = [
  "topic:claude-code",
  "topic:mcp-server",
  "claude skills in:name,description",
  "stars:>50", // anything new and popular
];

export const DEVTO_TAGS: string[] = ["showdev", "sideprojects", "claude", "ai", "opensource", "webdev"];

export const HN_QUERIES: { query: string; tags: string }[] = [
  { query: "", tags: "show_hn" },
  { query: "claude code", tags: "story" },
  { query: "mcp server", tags: "story" },
];

export const RSS_FEEDS: { name: string; url: string; lang: "en" | "de"; popularity: number }[] = [
  { name: "heise developer", url: "https://www.heise.de/developer/rss/news-atom.xml", lang: "de", popularity: 20 },
  { name: "golem", url: "https://rss.golem.de/rss.php?feed=ATOM1.0", lang: "de", popularity: 15 },
  { name: "t3n", url: "https://t3n.de/rss.xml", lang: "de", popularity: 15 },
  { name: "Simon Willison", url: "https://simonwillison.net/atom/everything/", lang: "en", popularity: 30 },
];

export const MAX_AGE_DAYS = 14; // ignore items older than this when ingesting
export const RETENTION_DAYS = 45; // delete unswiped items older than this
