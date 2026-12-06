import { RSS_FEEDS } from "../config";
import type { RawItem } from "../types";
import { decodeEntities, getText, isHttpUrl, plain } from "./util";

export interface FeedEntry {
  title: string;
  url: string;
  summary: string;
  author: string;
  publishedAt: number;
  categories: string[];
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : null;
}

function cdata(s: string | null): string {
  return (s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
}

function linkOf(block: string): string {
  // Atom: prefer rel="alternate" (or no rel) href; RSS: <link>text</link>
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>(?:([^<]*)<\/link>)?/gi)];
  for (const [, attrs, text] of links) {
    const href = attrs.match(/href=["']([^"']+)["']/i)?.[1];
    const rel = attrs.match(/rel=["']([^"']+)["']/i)?.[1];
    if (href && (!rel || rel === "alternate")) return decodeEntities(href);
    if (!href && text?.trim()) return decodeEntities(cdata(text));
  }
  const guid = cdata(tag(block, "guid"));
  return isHttpUrl(guid) ? guid : "";
}

/** Minimal RSS 2.0 / Atom parser (no DOM in Workers). */
export function parseFeed(xml: string): FeedEntry[] {
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  return blocks
    .map((b) => {
      const date = cdata(tag(b, "published") ?? tag(b, "pubDate") ?? tag(b, "updated") ?? tag(b, "dc:date"));
      const authorBlock = tag(b, "author");
      const author = cdata(authorBlock ? tag(authorBlock, "name") ?? authorBlock : tag(b, "dc:creator"));
      const categories = [
        ...[...b.matchAll(/<category\b[^>]*term=["']([^"']+)["']/gi)].map((m) => m[1]),
        ...[...b.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map((m) => cdata(m[1])),
      ];
      return {
        title: plain(cdata(tag(b, "title")), 200),
        url: linkOf(b),
        summary: plain(cdata(tag(b, "summary") ?? tag(b, "description") ?? tag(b, "content"))),
        author: plain(author, 60).replace(/^\/u\//, ""),
        publishedAt: Date.parse(date) || Date.now(),
        categories: categories.map((c) => decodeEntities(c).toLowerCase()).filter(Boolean).slice(0, 5),
      };
    })
    .filter((e) => e.title && isHttpUrl(e.url));
}

export async function fetchRss(fetcher: typeof fetch): Promise<RawItem[]> {
  const out: RawItem[] = [];
  const results = await Promise.allSettled(RSS_FEEDS.map(async (f) => ({ f, entries: parseFeed(await getText(fetcher, f.url)) })));
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    const { f, entries } = r.value;
    for (const e of entries) {
      out.push({ source: `rss:${f.name}`, url: e.url, title: e.title, summary: e.summary, author: e.author, popularity: f.popularity, publishedAt: e.publishedAt, tags: e.categories, lang: f.lang });
    }
  }
  if (out.length === 0 && results.every((r) => r.status === "rejected")) throw new Error("all RSS feeds failed");
  return out;
}
