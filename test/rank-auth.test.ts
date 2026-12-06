import { describe, expect, it } from "vitest";
import { makeSession, verifySession } from "../src/auth";
import { sourceForHour, SOURCE_NAMES } from "../src/ingest";
import { rank, score, type Candidate } from "../src/rank";

const now = Date.parse("2026-12-06T12:00:00Z");
const c = (o: Partial<Candidate>): Candidate => ({ id: "x", source: "github", lang: "en", tags: [], popularity: 100, relevance: 0.5, published_at: now - 3_600_000, ...o });

describe("rank", () => {
  it("prefers relevant, fresh, liked items", () => {
    const aff = new Map([["tag:mcp", 6]]);
    expect(score(c({ relevance: 0.9 }), aff, now)).toBeGreaterThan(score(c({ relevance: 0.1 }), aff, now));
    expect(score(c({}), aff, now)).toBeGreaterThan(score(c({ published_at: now - 20 * 86_400_000 }), aff, now));
    expect(score(c({ tags: ["mcp"] }), aff, now)).toBeGreaterThan(score(c({}), aff, now));
  });

  it("interleaves sources", () => {
    const cands = [
      ...Array.from({ length: 5 }, (_, i) => c({ id: `g${i}`, source: "github", relevance: 1 })),
      ...Array.from({ length: 5 }, (_, i) => c({ id: `h${i}`, source: "hackernews", relevance: 0.2 })),
      ...Array.from({ length: 5 }, (_, i) => c({ id: `d${i}`, source: "devto", relevance: 0.2 })),
    ];
    const top = rank(cands, new Map(), now, 6).map((x) => x.source);
    for (let i = 2; i < top.length; i++) expect(top[i] === top[i - 1] && top[i] === top[i - 2]).toBe(false);
  });
});

describe("auth", () => {
  it("round-trips and rejects tampering, wrong secret, expiry", async () => {
    const t = await makeSession("pw", now);
    expect(await verifySession("pw", t, now)).toBe(true);
    expect(await verifySession("other", t, now)).toBe(false);
    expect(await verifySession("pw", t.replace(/^\d+/, "9999999999"), now)).toBe(false);
    expect(await verifySession("pw", t, now + 91 * 86_400_000)).toBe(false);
    expect(await verifySession("pw", null, now)).toBe(false);
  });
});

describe("cron rotation", () => {
  it("covers every source within a day", () => {
    const seen = new Set(Array.from({ length: 24 }, (_, h) => sourceForHour(new Date(Date.UTC(2026, 0, 1, h)))));
    expect(seen.size).toBe(SOURCE_NAMES.length);
  });
});
