import { ENABLED_SOURCES, MAX_AGE_DAYS, MIN_RELEVANCE, RETENTION_DAYS } from "./config";
import { enrich } from "./enrich";
import { fetchDevto } from "./sources/devto";
import { fetchGithub } from "./sources/github";
import { fetchHn } from "./sources/hn";
import { fetchLobsters } from "./sources/lobsters";
import { fetchReddit } from "./sources/reddit";
import { fetchRss } from "./sources/rss";
import type { Env, Item, RawItem } from "./types";

type SourceFn = (env: Env, since: number) => Promise<RawItem[]>;

export const SOURCES: Record<string, SourceFn> = {
  hackernews: (_e, since) => fetchHn(fetch, since),
  github: (e, since) => fetchGithub(fetch, since, e.GITHUB_TOKEN),
  devto: () => fetchDevto(fetch),
  lobsters: () => fetchLobsters(fetch),
  reddit: () => fetchReddit(fetch),
  rss: () => fetchRss(fetch),
};

export const SOURCE_NAMES: string[] = [...ENABLED_SOURCES];

/** Each hourly cron run handles one source, keeping CPU per run small on the free plan. */
export function sourceForHour(date: Date): string {
  return SOURCE_NAMES[date.getUTCHours() % SOURCE_NAMES.length];
}

export async function dedupe(raw: RawItem[], now: number): Promise<Item[]> {
  const minTs = now - MAX_AGE_DAYS * 86_400_000;
  const byId = new Map<string, Item>();
  for (const r of raw) {
    if (!r.title || !r.url || !(r.publishedAt >= minTs)) continue;
    const it = await enrich(r);
    if (it.relevance < MIN_RELEVANCE) continue;
    const prev = byId.get(it.id);
    if (!prev || it.popularity > prev.popularity) byId.set(it.id, it);
  }
  return [...byId.values()];
}

export async function saveItems(db: D1Database, items: Item[], now: number): Promise<void> {
  const stmt = db.prepare(
    `INSERT INTO items (id, source, url, title, summary, author, lang, tags, popularity, relevance, published_at, fetched_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
     ON CONFLICT(id) DO UPDATE SET popularity = MAX(items.popularity, excluded.popularity), fetched_at = excluded.fetched_at`,
  );
  for (let i = 0; i < items.length; i += 50) {
    await db.batch(
      items.slice(i, i + 50).map((it) =>
        stmt.bind(it.id, it.source, it.url, it.title, it.summary, it.author, it.lang, JSON.stringify(it.tags), it.popularity, it.relevance, it.publishedAt, now),
      ),
    );
  }
}

export async function runIngest(env: Env, sources: string[]): Promise<Record<string, number | string>> {
  const now = Date.now();
  const since = now - MAX_AGE_DAYS * 86_400_000;
  const run = await env.DB.prepare("INSERT INTO ingest_runs (started_at) VALUES (?) RETURNING id").bind(now).first<{ id: number }>();
  const stats: Record<string, number | string> = {};
  const raw: RawItem[] = [];
  const results = await Promise.allSettled(sources.map(async (s) => ({ s, items: await SOURCES[s](env, since) })));
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      raw.push(...r.value.items);
      stats[sources[i]] = r.value.items.length;
    } else {
      stats[sources[i]] = `error: ${String(r.reason?.message ?? r.reason).slice(0, 120)}`;
    }
  });
  const items = await dedupe(raw, now);
  await saveItems(env.DB, items, now);
  stats.saved = items.length;
  await env.DB.prepare("DELETE FROM items WHERE published_at < ? AND id NOT IN (SELECT item_id FROM swipes)").bind(now - RETENTION_DAYS * 86_400_000).run();
  await env.DB.prepare("DELETE FROM ingest_runs WHERE started_at < ?").bind(now - 30 * 86_400_000).run();
  await env.DB.prepare("UPDATE ingest_runs SET finished_at = ?, stats = ? WHERE id = ?").bind(Date.now(), JSON.stringify(stats), run!.id).run();
  return stats;
}
