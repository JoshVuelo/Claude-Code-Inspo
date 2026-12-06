import { clearCookie, makeSession, readCookie, sessionCookie, timingSafeEqual, verifySession } from "./auth";
import { MIN_RELEVANCE } from "./config";
import { runIngest, SOURCE_NAMES, sourceForHour } from "./ingest";
import { affinityKeys, DECISION_WEIGHT, rank } from "./rank";
import type { Decision, Env } from "./types";

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });

const FEED_TAGS = new Set(["business", "life", "automation", "claude-code", "mcp"]);
const STATUSES = new Set(["idea", "started", "built"]);
const DECISIONS = new Set<Decision>(["keep", "discard", "super"]);

interface ItemRow {
  id: string;
  source: string;
  url: string;
  title: string;
  summary: string;
  author: string;
  lang: string;
  tags: string;
  popularity: number;
  relevance: number;
  published_at: number;
}

const toApi = <T extends ItemRow>(r: T) => ({ ...r, tags: JSON.parse(r.tags) as string[] });

async function loadAffinity(db: D1Database): Promise<Map<string, number>> {
  const { results } = await db.prepare("SELECT key, score FROM affinity").all<{ key: string; score: number }>();
  return new Map(results.map((r) => [r.key, r.score]));
}

async function bumpAffinity(db: D1Database, keys: string[], delta: number) {
  const stmt = db.prepare("INSERT INTO affinity (key, score) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET score = affinity.score + ?2");
  if (keys.length) await db.batch(keys.map((k) => stmt.bind(k, delta)));
}

async function feed(env: Env, url: URL) {
  const lang = url.searchParams.get("lang");
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const exclude = (url.searchParams.get("exclude") ?? "").split(",").filter((s) => /^[0-9a-f]{24}$/.test(s)).slice(0, 100);
  const where = ["s.item_id IS NULL", "i.relevance >= ?"];
  const binds: unknown[] = [MIN_RELEVANCE];
  const topic = url.searchParams.get("tag");
  if (topic && FEED_TAGS.has(topic)) {
    where.push("i.tags LIKE ?");
    binds.push(`%"${topic}"%`);
  }
  if (lang === "en" || lang === "de") {
    where.push("i.lang = ?");
    binds.push(lang);
  }
  if (exclude.length) {
    where.push(`i.id NOT IN (${exclude.map(() => "?").join(",")})`);
    binds.push(...exclude);
  }
  const { results } = await env.DB.prepare(
    `SELECT i.* FROM items i LEFT JOIN swipes s ON s.item_id = i.id WHERE ${where.join(" AND ")} ORDER BY i.published_at DESC LIMIT 400`,
  )
    .bind(...binds)
    .all<ItemRow>();
  const rows = results.map((r) => toApi(r));
  const ranked = rank(rows, await loadAffinity(env.DB), Date.now(), limit);
  const remaining = rows.length;
  return json({ items: ranked, remaining });
}

async function swipe(env: Env, body: { id?: string; decision?: Decision }) {
  if (!body.id || !body.decision || !DECISIONS.has(body.decision)) return json({ error: "id and decision required" }, 400);
  const item = await env.DB.prepare("SELECT source, lang, tags FROM items WHERE id = ?").bind(body.id).first<{ source: string; lang: string; tags: string }>();
  if (!item) return json({ error: "not found" }, 404);
  const prev = await env.DB.prepare("SELECT decision FROM swipes WHERE item_id = ?").bind(body.id).first<{ decision: Decision }>();
  const keys = affinityKeys({ ...item, tags: JSON.parse(item.tags) });
  if (prev) await bumpAffinity(env.DB, keys, -DECISION_WEIGHT[prev.decision]);
  await env.DB.prepare("INSERT INTO swipes (item_id, decision, swiped_at) VALUES (?1, ?2, ?3) ON CONFLICT(item_id) DO UPDATE SET decision = ?2, swiped_at = ?3")
    .bind(body.id, body.decision, Date.now())
    .run();
  await bumpAffinity(env.DB, keys, DECISION_WEIGHT[body.decision]);
  return json({ ok: true });
}

async function undo(env: Env) {
  const last = await env.DB.prepare(
    "SELECT s.item_id, s.decision, i.source, i.lang, i.tags FROM swipes s JOIN items i ON i.id = s.item_id ORDER BY s.swiped_at DESC LIMIT 1",
  ).first<{ item_id: string; decision: Decision; source: string; lang: string; tags: string }>();
  if (!last) return json({ item: null });
  await env.DB.prepare("DELETE FROM swipes WHERE item_id = ?").bind(last.item_id).run();
  await bumpAffinity(env.DB, affinityKeys({ ...last, tags: JSON.parse(last.tags) }), -DECISION_WEIGHT[last.decision]);
  const item = await env.DB.prepare("SELECT * FROM items WHERE id = ?").bind(last.item_id).first<ItemRow>();
  return json({ item: item ? toApi(item) : null });
}

async function library(env: Env) {
  const { results } = await env.DB.prepare(
    `SELECT i.*, s.decision, s.swiped_at, COALESCE(n.note, '') AS note, COALESCE(n.status, 'idea') AS status
     FROM swipes s JOIN items i ON i.id = s.item_id LEFT JOIN notes n ON n.item_id = i.id
     WHERE s.decision IN ('keep', 'super') ORDER BY (s.decision = 'super') DESC, s.swiped_at DESC`,
  ).all<ItemRow & { decision: string; swiped_at: number; note: string; status: string }>();
  return results.map((r) => toApi(r));
}

async function updateNote(env: Env, id: string, body: { note?: string; status?: string }) {
  const status = body.status && STATUSES.has(body.status) ? body.status : null;
  const note = typeof body.note === "string" ? body.note.slice(0, 5000) : null;
  const exists = await env.DB.prepare("SELECT 1 FROM swipes WHERE item_id = ? AND decision IN ('keep','super')").bind(id).first();
  if (!exists) return json({ error: "not in library" }, 404);
  await env.DB.prepare(
    `INSERT INTO notes (item_id, note, status, updated_at) VALUES (?1, COALESCE(?2, ''), COALESCE(?3, 'idea'), ?4)
     ON CONFLICT(item_id) DO UPDATE SET note = COALESCE(?2, notes.note), status = COALESCE(?3, notes.status), updated_at = ?4`,
  )
    .bind(id, note, status, Date.now())
    .run();
  return json({ ok: true });
}

function exportMarkdown(rows: Awaited<ReturnType<typeof library>>): string {
  const lines = ["# Swipe Inspo library", "", `_Exported ${new Date().toISOString().slice(0, 10)}_`, ""];
  for (const r of rows) {
    lines.push(`## ${r.decision === "super" ? "⭐ " : ""}[${r.title.replace(/[[\]]/g, "")}](${r.url})`);
    lines.push(`- Source: ${r.source} · Status: ${r.status} · Tags: ${r.tags.join(", ") || "none"}`);
    if (r.summary) lines.push(`- ${r.summary}`);
    if (r.note) lines.push("", r.note);
    lines.push("");
  }
  return lines.join("\n");
}

async function stats(env: Env) {
  const [counts, bySource, topTags, lastRuns, pending] = await Promise.all([
    env.DB.prepare("SELECT decision, COUNT(*) AS n FROM swipes GROUP BY decision").all(),
    env.DB.prepare(
      `SELECT CASE WHEN i.source LIKE 'rss:%' THEN 'rss' ELSE i.source END AS source,
              SUM(s.decision IN ('keep','super')) AS kept, SUM(s.decision = 'discard') AS discarded
       FROM swipes s JOIN items i ON i.id = s.item_id GROUP BY 1 ORDER BY kept DESC`,
    ).all(),
    env.DB.prepare("SELECT substr(key, 5) AS tag, score FROM affinity WHERE key LIKE 'tag:%' ORDER BY score DESC LIMIT 10").all(),
    env.DB.prepare("SELECT started_at, finished_at, stats FROM ingest_runs ORDER BY id DESC LIMIT 6").all(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM items i LEFT JOIN swipes s ON s.item_id = i.id WHERE s.item_id IS NULL").first<{ n: number }>(),
  ]);
  return json({
    counts: counts.results,
    bySource: bySource.results,
    topTags: topTags.results,
    runs: lastRuns.results.map((r) => ({ ...r, stats: JSON.parse(String(r.stats)) })),
    unswiped: pending?.n ?? 0,
  });
}

async function readBody<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  const secret = env.APP_PASSWORD;
  if (!secret) return json({ error: "APP_PASSWORD is not configured" }, 503);
  const secure = url.protocol === "https:";

  // Same-origin guard for writes (cookie is SameSite=Strict too).
  if (req.method !== "GET") {
    const origin = req.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "bad origin" }, 403);
  }

  if (path === "/api/login" && req.method === "POST") {
    const { password } = await readBody<{ password?: string }>(req);
    if (!password || !timingSafeEqual(password, secret)) {
      await new Promise((r) => setTimeout(r, 800));
      return json({ error: "wrong password" }, 401);
    }
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(await makeSession(secret), secure) });
  }
  if (path === "/api/logout" && req.method === "POST") return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });

  if (!(await verifySession(secret, readCookie(req)))) return json({ error: "unauthorized" }, 401);

  if (path === "/api/me") return json({ ok: true });
  if (path === "/api/feed" && req.method === "GET") return feed(env, url);
  if (path === "/api/swipe" && req.method === "POST") return swipe(env, await readBody(req));
  if (path === "/api/undo" && req.method === "POST") return undo(env);
  if (path === "/api/library" && req.method === "GET") return json({ items: await library(env) });
  if (path === "/api/library/export.md" && req.method === "GET")
    return new Response(exportMarkdown(await library(env)), {
      headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": 'attachment; filename="swipe-inspo-library.md"' },
    });
  const m = path.match(/^\/api\/library\/([0-9a-f]{24})$/);
  if (m && req.method === "PATCH") return updateNote(env, m[1], await readBody(req));
  if (m && req.method === "DELETE") {
    await env.DB.prepare("DELETE FROM swipes WHERE item_id = ?").bind(m[1]).run();
    return json({ ok: true });
  }
  if (path === "/api/stats" && req.method === "GET") return stats(env);
  if (path === "/api/ingest" && req.method === "POST") {
    const which = url.searchParams.get("source");
    if (which && !SOURCE_NAMES.includes(which)) return json({ error: "unknown source" }, 400);
    const sources = which ? [which] : SOURCE_NAMES;
    return json({ stats: await runIngest(env, sources) });
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(req, env, url);
      } catch (e) {
        console.error(e);
        return json({ error: "server error" }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(controller, env, ctx): Promise<void> {
    const source = sourceForHour(new Date(controller.scheduledTime));
    ctx.waitUntil(runIngest(env, [source]).then((s) => console.log("ingest", source, JSON.stringify(s))));
  },
} satisfies ExportedHandler<Env>;
