import { describe, expect, it } from "vitest";
import { detectLang, idFor, inferTags, normalizeUrl, relevance } from "../src/enrich";
import type { RawItem } from "../src/types";

const raw = (o: Partial<RawItem>): RawItem => ({ source: "hackernews", url: "https://x.dev", title: "", summary: "", author: "", popularity: 0, publishedAt: 0, tags: [], ...o });

describe("enrich", () => {
  it("detects German vs English", () => {
    expect(detectLang("Ich habe ein neues Tool für die Arbeit mit Claude gebaut")).toBe("de");
    expect(detectLang("I built a new tool for working with Claude")).toBe("en");
    expect(detectLang("Größenänderung")).toBe("de");
  });

  it("tags Claude Code / MCP items", () => {
    const tags = inferTags(raw({ title: "Show HN: An MCP server that lets Claude Code drive your browser", tags: ["show-hn", "TypeScript"] }));
    expect(tags).toEqual(expect.arrayContaining(["claude-code", "claude", "mcp", "show-hn", "typescript", "web"]));
  });

  it("scores buildable projects above business news", () => {
    const build = raw({ title: "I built an open source CLI agent with Claude", summary: "weekend project" });
    const news = raw({ title: "Startup raises $40M funding, hiring engineers", summary: "stock up" });
    expect(relevance(build, inferTags(build))).toBeGreaterThanOrEqual(0.5);
    expect(relevance(news, inferTags(news))).toBeLessThan(0.3);
  });

  it("normalizes urls for dedupe", async () => {
    expect(normalizeUrl("https://www.example.com/a/?utm_source=x&id=2#top")).toBe("https://example.com/a/?id=2");
    expect(await idFor("https://www.example.com/a?utm_medium=rss")).toBe(await idFor("https://example.com/a"));
    expect(await idFor("https://example.com/a")).toMatch(/^[0-9a-f]{24}$/);
  });
});
