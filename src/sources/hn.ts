import { HN_QUERIES } from "../config";
import type { RawItem } from "../types";
import { getJson, isHttpUrl, plain } from "./util";

interface Hit {
  objectID: string;
  title: string | null;
  url: string | null;
  author: string;
  points: number | null;
  created_at_i: number;
  story_text?: string | null;
}

export function parseHn(data: { hits: Hit[] }): RawItem[] {
  return data.hits
    .filter((h) => h.title)
    .map((h) => {
      const discussion = `https://news.ycombinator.com/item?id=${h.objectID}`;
      return {
        source: "hackernews",
        url: isHttpUrl(h.url) ? h.url : discussion,
        title: h.title!.replace(/^Show HN:\s*/i, ""),
        summary: plain(h.story_text) || (h.title!.startsWith("Show HN") ? "Show HN project" : ""),
        author: h.author,
        popularity: h.points ?? 0,
        publishedAt: h.created_at_i * 1000,
        tags: /^Show HN/i.test(h.title!) ? ["show-hn"] : [],
        lang: "en" as const,
      };
    });
}

export async function fetchHn(fetcher: typeof fetch, since: number): Promise<RawItem[]> {
  const out: RawItem[] = [];
  for (const q of HN_QUERIES) {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q.query)}&tags=${q.tags}&numericFilters=created_at_i>${Math.floor(since / 1000)},points>5&hitsPerPage=40`;
    out.push(...parseHn(await getJson(fetcher, url)));
  }
  return out;
}
