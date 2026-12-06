export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_PASSWORD?: string;
  GITHUB_TOKEN?: string;
}

/** Item as returned by a source adapter, before enrichment. */
export interface RawItem {
  source: string;
  url: string;
  title: string;
  summary: string;
  author: string;
  popularity: number;
  publishedAt: number; // ms epoch
  tags: string[];
  lang?: "en" | "de";
}

export interface Item extends RawItem {
  id: string;
  lang: "en" | "de";
  relevance: number;
}

export type Decision = "keep" | "discard" | "super";

export type Fetcher_ = (url: string, init?: RequestInit) => Promise<Response>;
