import type { Decision } from "./types";

// Typical "good" popularity per source, to put sources on one scale.
const POP_SCALE: Record<string, number> = { hackernews: 100, github: 150, devto: 40, lobsters: 20, reddit: 150 };

export interface Candidate {
  id: string;
  source: string;
  lang: string;
  tags: string[];
  popularity: number;
  relevance: number;
  published_at: number;
}

export function affinityKeys(c: Pick<Candidate, "source" | "lang" | "tags">): string[] {
  const src = c.source.startsWith("rss:") ? "rss" : c.source;
  return [`src:${src}`, `lang:${c.lang}`, ...c.tags.map((t) => `tag:${t}`)];
}

export const DECISION_WEIGHT: Record<Decision, number> = { keep: 1, super: 2, discard: -0.5 };

export function score(c: Candidate, affinity: Map<string, number>, now: number): number {
  const scale = POP_SCALE[c.source.startsWith("rss:") ? "rss" : c.source] ?? 30;
  const pop = Math.log10(1 + c.popularity / scale) * 1.5; // ~0..2
  const ageH = Math.max(0, (now - c.published_at) / 3_600_000);
  const fresh = Math.exp(-ageH / 96); // half-ish after ~3 days
  let aff = 0;
  for (const k of affinityKeys(c)) aff += Math.tanh((affinity.get(k) ?? 0) / 6);
  return c.relevance * 3 + pop + fresh * 1.5 + aff * 0.8;
}

/** Rank, then interleave so one source can't dominate the top of the stack. */
export function rank<T extends Candidate>(cands: T[], affinity: Map<string, number>, now: number, limit: number): T[] {
  const scored = cands.map((c) => ({ c, s: score(c, affinity, now) })).sort((a, b) => b.s - a.s);
  const out: T[] = [];
  const recent: string[] = [];
  const pool = [...scored];
  while (out.length < limit && pool.length) {
    // pick best item whose source isn't among the last 2 picked, if any
    let i = pool.findIndex((p) => !recent.slice(-2).includes(p.c.source));
    if (i < 0) i = 0;
    const [p] = pool.splice(i, 1);
    out.push(p.c);
    recent.push(p.c.source);
  }
  return out;
}
