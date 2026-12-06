import { DEVTO_TAGS } from "../config";
import type { RawItem } from "../types";
import { getJson, plain } from "./util";

interface Article {
  title: string;
  url: string;
  description: string | null;
  positive_reactions_count: number;
  published_at: string;
  tag_list: string[] | string;
  user: { username: string };
}

export function parseDevto(data: Article[]): RawItem[] {
  return data.map((a) => ({
    source: "devto",
    url: a.url,
    title: a.title,
    summary: plain(a.description),
    author: a.user?.username ?? "",
    popularity: a.positive_reactions_count ?? 0,
    publishedAt: Date.parse(a.published_at),
    tags: Array.isArray(a.tag_list) ? a.tag_list : String(a.tag_list || "").split(",").map((t) => t.trim()).filter(Boolean),
  }));
}

export async function fetchDevto(fetcher: typeof fetch): Promise<RawItem[]> {
  const out: RawItem[] = [];
  for (const tag of DEVTO_TAGS) {
    out.push(...parseDevto(await getJson(fetcher, `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=7&per_page=25`)));
  }
  return out;
}
