import type { RawItem } from "../types";
import { getJson, isHttpUrl, plain } from "./util";

interface Story {
  title: string;
  url: string;
  comments_url: string;
  score: number;
  created_at: string;
  description_plain?: string;
  description?: string;
  tags: string[];
  submitter_user: string | { username: string };
}

export function parseLobsters(data: Story[]): RawItem[] {
  return data.map((s) => ({
    source: "lobsters",
    url: isHttpUrl(s.url) ? s.url : s.comments_url,
    title: s.title,
    summary: plain(s.description_plain ?? s.description),
    author: typeof s.submitter_user === "string" ? s.submitter_user : s.submitter_user?.username ?? "",
    popularity: s.score,
    publishedAt: Date.parse(s.created_at),
    tags: s.tags ?? [],
    lang: "en" as const,
  }));
}

export async function fetchLobsters(fetcher: typeof fetch): Promise<RawItem[]> {
  return parseLobsters(await getJson(fetcher, "https://lobste.rs/hottest.json"));
}
