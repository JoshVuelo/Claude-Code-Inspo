export const UA = "swipe-inspo/0.1 (personal inspiration feed; +https://github.com/JoshVuelo/Claude-Code-Inspo)";

export async function getJson<T>(fetcher: typeof fetch, url: string, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetcher(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

export async function getText(fetcher: typeof fetch, url: string): Promise<string> {
  const res = await fetcher(url, { headers: { "User-Agent": UA, Accept: "application/atom+xml, application/rss+xml, application/xml, text/xml, */*" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return await res.text();
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Strip HTML to plain text and clamp length. */
export function plain(html: string | null | undefined, max = 400): string {
  if (!html) return "";
  let s = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  s = decodeEntities(s); // feeds often double-encode HTML
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
  s = decodeEntities(s).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

export function isHttpUrl(u: string | null | undefined): u is string {
  if (!u) return false;
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch {
    return false;
  }
}
