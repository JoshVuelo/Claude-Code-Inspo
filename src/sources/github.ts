import { GITHUB_QUERIES } from "../config";
import type { RawItem } from "../types";
import { getJson, plain } from "./util";

interface Repo {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  topics?: string[];
  created_at: string;
  owner: { login: string };
  fork: boolean;
  archived: boolean;
}

export function parseGithub(data: { items: Repo[] }): RawItem[] {
  return data.items
    .filter((r) => !r.fork && !r.archived && r.description)
    .map((r) => ({
      source: "github",
      url: r.html_url,
      title: r.full_name,
      summary: plain(r.description),
      author: r.owner.login,
      popularity: r.stargazers_count,
      publishedAt: Date.parse(r.created_at),
      tags: [...(r.language ? [r.language.toLowerCase()] : []), ...(r.topics ?? []).slice(0, 5)],
    }));
}

export async function fetchGithub(fetcher: typeof fetch, since: number, token?: string): Promise<RawItem[]> {
  const day = new Date(since).toISOString().slice(0, 10);
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const out: RawItem[] = [];
  for (const q of GITHUB_QUERIES) {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(`${q} created:>${day}`)}&sort=stars&order=desc&per_page=30`;
    out.push(...parseGithub(await getJson(fetcher, url, headers)));
  }
  return out;
}
