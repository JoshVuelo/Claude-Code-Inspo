import type { Item, RawItem } from "./types";

const DE_WORDS = new Set("der die das und ist nicht mit für auf ein eine einen ich wir sie es zu von im den dem bei auch wie oder aus nach über mehr kann werden wird sind hat haben noch nur jetzt neue neuen".split(" "));
const EN_WORDS = new Set("the and is of to with for this that you it on in a an are be was have has my your from how what i we can will new built".split(" "));

export function detectLang(text: string): "en" | "de" {
  const words = text.toLowerCase().match(/[a-zäöüß]+/g) ?? [];
  let de = (text.match(/[äöüß]/gi)?.length ?? 0) * 0.5;
  let en = 0;
  for (const w of words) {
    if (DE_WORDS.has(w)) de++;
    if (EN_WORDS.has(w)) en++;
  }
  return de > en ? "de" : "en";
}

// tag -> keywords (lowercase, matched on word-ish boundaries)
const TAG_RULES: [string, RegExp][] = [
  ["claude-code", /\bclaude[ -]?code\b|\bclaude\.md\b|\bsubagents?\b|\bclaude skills?\b/],
  ["claude", /\bclaude\b|\banthropic\b/],
  ["mcp", /\bmcp\b|model context protocol/],
  ["ai-agents", /\bagents?\b|\bagentic\b|\bagenten\b/],
  ["llm", /\bllms?\b|\bgpt\b|\bopenai\b|\bgemini\b|\bollama\b|\blocal ?llm\b|\bki\b|\bai\b/],
  ["cli", /\bcli\b|\bterminal\b|\bcommand[- ]line\b|\btui\b/],
  ["devtools", /\bdev ?tools?\b|\bide\b|\bvs ?code\b|\blinter\b|\bdebugg|\bgit\b|\bci\/cd\b|\bentwickler/],
  ["automation", /\bautomat|\bworkflow|\bbot\b|\bscrap/],
  ["web", /\bweb ?app|\bwebsite|\bnext\.?js\b|\breact\b|\bsvelte\b|\bvue\b|\bfrontend\b|\bbrowser\b/],
  ["mobile", /\bios\b|\bandroid\b|\bmobile\b|\bapp store\b|\bpwa\b/],
  ["self-hosted", /\bself[- ]?host|\bhomelab\b|\bdocker\b|\braspberry\b|\bhome ?assistant\b/],
  ["data", /\bdata(base|set)?\b|\bsql\b|\banalytics\b|\bdashboard\b|\bvisuali/],
  ["game", /\bgames?\b|\bspiel/],
  ["productivity", /\bproductiv|\bnotes?\b|\btodo\b|\bcalendar\b|\bproduktiv/],
  ["security", /\bsecurity\b|\bvulnerab|\bauth\b|\bsicherheit|\bprivacy\b|\bdatenschutz/],
  ["business", /\bsaas\b|\bmrr\b|\brevenue\b|\bcustomers?\b|\bstartup\b|\bmicro-?saas\b|\bpaying\b|\bmonetiz|\bpricing\b|\bumsatz\b|\bkunden\b|\bselbstst[aä]ndig|\binvoice|\brechnung/],
  ["life", /\bpersonal\b|\bfamily\b|\bbudget\b|\bhabits?\b|\brecipes?\b|\bhome\b|\bhealth\b|\bfinance|\btravel\b|\bparents?\b|\bprivat\b|\bhaushalt|\bfamilie\b|\breceipts?\b|\bfitness\b|\bmeal\b|\bphotos?\b/],
  ["side-project", /\bside ?project|\bi (built|made|created)\b|\bshow hn\b|\bweekend project|\bhabe .* gebaut|\bselbst gebaut/],
  ["open-source", /\bopen[- ]?source\b|\bmit licen|\bgithub\.com\//],
];

const LANG_TAGS = new Set(["python", "typescript", "javascript", "rust", "go", "swift", "kotlin", "java", "c++", "c#", "ruby", "php", "zig", "elixir"]);

// Signals that something is buildable inspiration vs. plain news.
const BUILD = /\bi (built|made|created|wrote|launched|automated)\b|\bshow hn\b|\bside ?project\b|\bweekend project\b|\bmy (first|new) (app|tool|bot)\b|\bgebaut\b|\bentwickelt\b|\bhow i\b|\bwe built\b/;
const TOOL = /\b(tool|app|cli|plugin|extension|bot|script|automation|workflow|agent|mcp|dashboard|saas|template|skill|pipeline|scraper|assistant|tracker)s?\b/;
const VALUE = /\bsaves? (me )?(hours|time)\b|\bautomates?\b|\breplaces?\b|\bmrr\b|\brevenue\b|\bcustomers?\b|\bpaying\b|\bbudget\b|\binvoice|\breceipts?\b|\bevery (day|week|morning)\b|\bspart zeit\b|\bautomatisiert\b|\bkunden\b|\bproblem\b/;
const NEGATIVE = /\bhiring\b|\blayoffs?\b|\bfunding\b|\braises \$|\bipo\b|\bstock\b|\bkurs\b|\baktie|\belection\b|\bwahl\b|\blawsuit\b|\bklage\b|\bangebot\b|\bdeal\b|\brabatt|\bsale\b|\bjob\b|\bstellen\b|\bnews\b|\bwhy\b.*\b(wrong|bad|dead)\b|\bopinion\b|\bwarum\b|\brant\b|\bmegathread\b|\bdiscussion\b|\bweekly\b|\bquestion\b|\bhelp\b|\bfrage\b|\bhilfe\b|\?\s*$/;

export function inferTags(raw: RawItem): string[] {
  const text = `${raw.title} ${raw.summary} ${raw.tags.join(" ")}`.toLowerCase();
  const tags = new Set<string>();
  for (const t of raw.tags) {
    const n = t.toLowerCase().trim();
    if (LANG_TAGS.has(n) || n.startsWith("r/") || n === "show-hn") tags.add(n);
  }
  for (const [tag, re] of TAG_RULES) if (re.test(text)) tags.add(tag);
  return [...tags].slice(0, 8);
}

/** 0..1: how likely this is something you could build or riff on with Claude Code. */
export function relevance(raw: RawItem, tags: string[]): number {
  const text = `${raw.title} ${raw.summary}`.toLowerCase();
  const title = raw.title.toLowerCase();
  let s = 0.15;
  if (BUILD.test(text)) s += 0.2;
  if (TOOL.test(text)) s += 0.15;
  if (VALUE.test(text)) s += 0.15;
  if (tags.includes("claude-code") || tags.includes("mcp") || tags.includes("claude")) s += 0.15;
  if (raw.source === "github" && raw.summary) s += 0.1;
  if (tags.includes("business") || tags.includes("life")) s += 0.05;
  if (NEGATIVE.test(title)) s -= 0.3;
  if (!raw.summary && raw.source !== "github") s -= 0.1;
  return Math.max(0, Math.min(1, Math.round(s * 100) / 100));
}

export function normalizeUrl(u: string): string {
  try {
    const p = new URL(u);
    p.hash = "";
    for (const k of [...p.searchParams.keys()]) if (/^(utm_|ref$|source$|wt_mc|wt\.mc)/i.test(k)) p.searchParams.delete(k);
    p.hostname = p.hostname.replace(/^(www\.|old\.|m\.)/, "");
    return p.toString().replace(/\/$/, "");
  } catch {
    return u;
  }
}

export async function idFor(url: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizeUrl(url)));
  return [...new Uint8Array(buf).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function enrich(raw: RawItem): Promise<Item> {
  const tags = inferTags(raw);
  return {
    ...raw,
    url: raw.url,
    tags,
    id: await idFor(raw.url),
    lang: raw.lang ?? detectLang(`${raw.title} ${raw.summary}`),
    relevance: relevance(raw, tags),
  };
}
