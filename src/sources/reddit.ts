import { REDDIT_SUBS } from "../config";
import type { RawItem } from "../types";
import { parseFeed } from "./rss";
import { getJson, getText, isHttpUrl, plain } from "./util";

interface Post {
  title: string;
  url: string;
  permalink: string;
  selftext: string;
  score: number;
  created_utc: number;
  author: string;
  subreddit: string;
  link_flair_text: string | null;
  over_18: boolean;
  stickied: boolean;
}

export function parseRedditJson(data: { data: { children: { data: Post }[] } }, lang: "en" | "de"): RawItem[] {
  return data.data.children
    .map((c) => c.data)
    .filter((p) => !p.over_18 && !p.stickied)
    .map((p) => {
      const thread = `https://www.reddit.com${p.permalink}`;
      return {
        source: "reddit",
        // Link to the thread: discussion is the inspiration; the external link is in the post.
        url: thread,
        title: p.title,
        summary: plain(p.selftext) || (isHttpUrl(p.url) && p.url !== thread ? p.url : ""),
        author: p.author,
        popularity: p.score,
        publishedAt: p.created_utc * 1000,
        tags: [`r/${p.subreddit}`.toLowerCase(), ...(p.link_flair_text ? [p.link_flair_text.toLowerCase()] : [])],
        lang,
      };
    });
}

export async function fetchReddit(fetcher: typeof fetch): Promise<RawItem[]> {
  const out: RawItem[] = [];
  let ok = 0;
  for (const { sub, lang } of REDDIT_SUBS) {
    try {
      out.push(...parseRedditJson(await getJson(fetcher, `https://www.reddit.com/r/${sub}/top.json?t=week&limit=25&raw_json=1`), lang));
      ok++;
    } catch {
      // Reddit often blocks JSON from cloud IPs; RSS is usually allowed.
      try {
        const entries = parseFeed(await getText(fetcher, `https://www.reddit.com/r/${sub}/top/.rss?t=week&limit=25`));
        out.push(...entries.map((e) => ({ source: "reddit", url: e.url, title: e.title, summary: e.summary, author: e.author, popularity: 10, publishedAt: e.publishedAt, tags: [`r/${sub}`.toLowerCase()], lang })));
        ok++;
      } catch {
        /* skip this subreddit */
      }
    }
  }
  if (ok === 0) throw new Error("all subreddits failed");
  return out;
}
