import { describe, expect, it } from "vitest";
import { parseDevto } from "../src/sources/devto";
import { parseGithub } from "../src/sources/github";
import { parseHn } from "../src/sources/hn";
import { parseLobsters } from "../src/sources/lobsters";
import { parseRedditJson } from "../src/sources/reddit";
import { parseFeed } from "../src/sources/rss";
import { plain } from "../src/sources/util";

describe("parsers", () => {
  it("hn: strips Show HN prefix and falls back to discussion url", () => {
    const [a, b] = parseHn({
      hits: [
        { objectID: "1", title: "Show HN: Tiny CLI for notes", url: "https://x.dev", author: "a", points: 42, created_at_i: 1_700_000_000 },
        { objectID: "2", title: "Ask HN: ideas?", url: null, author: "b", points: 3, created_at_i: 1_700_000_000, story_text: "<p>What &amp; why</p>" },
      ],
    });
    expect(a.title).toBe("Tiny CLI for notes");
    expect(a.tags).toContain("show-hn");
    expect(b.url).toBe("https://news.ycombinator.com/item?id=2");
    expect(b.summary).toBe("What & why");
  });

  it("github: skips forks and repos without description", () => {
    const base = { html_url: "https://github.com/a/b", stargazers_count: 10, language: "TypeScript", topics: ["mcp"], created_at: "2026-12-01T00:00:00Z", owner: { login: "a" }, fork: false, archived: false };
    const items = parseGithub({ items: [{ ...base, full_name: "a/b", description: "An MCP server" }, { ...base, full_name: "a/c", description: null }, { ...base, full_name: "a/d", description: "x", fork: true }] });
    expect(items).toHaveLength(1);
    expect(items[0].tags).toEqual(["typescript", "mcp"]);
  });

  it("devto: handles tag_list as string or array", () => {
    const base = { title: "t", url: "https://dev.to/x", description: "d", positive_reactions_count: 5, published_at: "2026-12-01T00:00:00Z", user: { username: "u" } };
    expect(parseDevto([{ ...base, tag_list: ["ai", "showdev"] }])[0].tags).toEqual(["ai", "showdev"]);
    expect(parseDevto([{ ...base, tag_list: "ai, showdev" }])[0].tags).toEqual(["ai", "showdev"]);
  });

  it("lobsters: submitter as string or object", () => {
    const base = { title: "t", url: "", comments_url: "https://lobste.rs/s/x", score: 7, created_at: "2026-12-01T00:00:00Z", tags: ["rust"] };
    expect(parseLobsters([{ ...base, submitter_user: "bob" }])[0]).toMatchObject({ author: "bob", url: "https://lobste.rs/s/x" });
    expect(parseLobsters([{ ...base, submitter_user: { username: "amy" } }])[0].author).toBe("amy");
  });

  it("reddit json: drops nsfw/stickied, links to thread", () => {
    const post = { title: "I built X", url: "https://x.dev", permalink: "/r/SideProject/comments/1/x/", selftext: "", score: 99, created_utc: 1_700_000_000, author: "me", subreddit: "SideProject", link_flair_text: null, over_18: false, stickied: false };
    const items = parseRedditJson({ data: { children: [{ data: post }, { data: { ...post, over_18: true } }, { data: { ...post, stickied: true } }] } }, "en");
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe("https://www.reddit.com/r/SideProject/comments/1/x/");
    expect(items[0].summary).toBe("https://x.dev");
  });

  it("rss: parses RSS 2.0 with CDATA", () => {
    const xml = `<?xml version="1.0"?><rss><channel><title>Feed</title><link>https://site.de</link>
      <item><title><![CDATA[Neues Tool für Entwickler]]></title><link>https://site.de/a?utm_source=rss</link>
      <description><![CDATA[<p>Ein <b>CLI</b> &amp; mehr</p>]]></description><pubDate>Fri, 04 Dec 2026 10:00:00 +0100</pubDate>
      <dc:creator>Max</dc:creator><category>Programmierung</category></item></channel></rss>`;
    const [e] = parseFeed(xml);
    expect(e).toMatchObject({ title: "Neues Tool für Entwickler", url: "https://site.de/a?utm_source=rss", summary: "Ein CLI & mehr", author: "Max", categories: ["programmierung"] });
    expect(e.publishedAt).toBe(Date.parse("2026-12-04T09:00:00Z"));
  });

  it("rss: parses Atom (reddit-style) with alternate link and author name", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><title>r/x</title><link rel="self" href="https://www.reddit.com/.rss"/>
      <entry><author><name>/u/alice</name></author><category term="SideProject" label="r/SideProject"/>
      <content type="html">&lt;p&gt;I made a thing&lt;/p&gt;</content><link href="https://www.reddit.com/r/SideProject/comments/abc/thing/" />
      <published>2026-12-05T12:00:00+00:00</published><title>My thing</title></entry></feed>`;
    const [e] = parseFeed(xml);
    expect(e).toMatchObject({ title: "My thing", url: "https://www.reddit.com/r/SideProject/comments/abc/thing/", summary: "I made a thing", author: "alice" });
  });

  it("plain: strips scripts and clamps", () => {
    expect(plain("<script>alert(1)</script>hi")).toBe("hi");
    expect(plain("a".repeat(500), 10)).toHaveLength(10);
  });
});
