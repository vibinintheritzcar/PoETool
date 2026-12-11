// Our weekly copy of the PoE2 wiki (public/data/wiki/, built by tools/data/build-wiki.mjs).
// Search runs in the browser over titles, summaries and each page's key terms; page text loads
// from one of 128 shard files on demand. Answers link to the live wiki page.

const SHARDS = 128;
const BASE = "/data/wiki";

export interface WikiHit {
  title: string;
  summary: string;
  url: string;
}

export interface WikiPage {
  title: string;
  url: string;
  text: string;
  truncated: boolean;
  built: string;
}

export interface WikiUnique {
  base?: string;
  class?: string;
  lvl?: number;
  implicits?: string[];
  explicits?: string[];
  flavour?: string[];
}

type IndexRow = [title: string, shard: number, summary: string, keys: string];

interface Index {
  built: string;
  pages: IndexRow[];
}

const MAX_TEXT = 7000;
const STOP = new Set(["the", "and", "for", "how", "what", "does", "do", "is", "are", "can", "get", "where", "why", "when", "with", "you", "your", "poe", "poe2", "path", "exile", "of", "to", "in", "a", "an", "on", "it", "my", "i"]);

export const wikiUrl = (title: string) => `https://www.poe2wiki.net/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

/** Must match shardOf() in tools/data/build-wiki.mjs. */
export function shardOf(title: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < title.length; i++) {
    h ^= title.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % SHARDS;
}

const cache = new Map<string, Promise<unknown>>();
function load<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`${BASE}/${path}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`wiki snapshot ${path}: ${r.status}`))));
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

const loadIndex = () => load<Index>("index.json");
export const wikiSnapshotDate = () => loadIndex().then((index) => index.built);
export const loadWikiUniques = () => load<{ built: string; uniques: Record<string, WikiUnique> }>("uniques.json").then((d) => d.uniques);

export const queryTerms = (q: string) =>
  q
    .toLowerCase()
    .match(/[a-z0-9][a-z0-9'-]*/g)
    ?.filter((w) => !STOP.has(w)) ?? [];

/** Scores one index row against a query. Exported for tests. */
export function scoreRow(row: IndexRow, query: string, words: string[]): number {
  const [title, , summary, keys] = row;
  const t = title.toLowerCase();
  const q = query.toLowerCase().trim();
  let score = 0;
  if (t === q) score += 60;
  else if (t.includes(q) && q.length > 3) score += 25;
  const keySet = new Set(keys.split(" "));
  const s = summary.toLowerCase();
  for (const w of words) {
    const stem = w.replace(/(ing|es|s)$/, "");
    if (t.split(/[\s(),:-]+/).some((tw) => tw === w || tw.replace(/(ing|es|s)$/, "") === stem)) score += 12;
    if (keySet.has(w) || [...keySet].some((k) => k.length > 3 && k.replace(/(ing|es|s)$/, "") === stem)) score += 5;
    if (s.includes(stem)) score += 2;
  }
  // Short titles are usually the main page for a topic.
  return score > 0 ? score - title.length / 40 : 0;
}

export async function searchWiki(query: string, limit = 6): Promise<WikiHit[]> {
  const index = await loadIndex();
  const words = queryTerms(query);
  if (!words.length) return [];
  return index.pages
    .map((row) => [row, scoreRow(row, query, words)] as const)
    .filter(([, s]) => s > 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([row]) => ({ title: row[0], summary: row[2], url: wikiUrl(row[0]) }));
}

export async function readWiki(title: string): Promise<WikiPage | undefined> {
  const index = await loadIndex();
  const lower = title.trim().toLowerCase();
  const row = index.pages.find((r) => r[0] === title) ?? index.pages.find((r) => r[0].toLowerCase() === lower);
  if (!row) return undefined;
  const shard = await load<Record<string, string>>(`pages/${shardOf(row[0])}.json`);
  const text = shard[row[0]];
  if (!text) return undefined;
  return { title: row[0], url: wikiUrl(row[0]), text: text.slice(0, MAX_TEXT), truncated: text.length > MAX_TEXT, built: index.built };
}

/** One permanent character bonus from the campaign, read from the wiki's list of quest rewards. */
export interface CampaignBonus {
  id: string;
  /** "Act 1", "Interludes"… */
  group: string;
  area: string;
  objective: string;
  reward: string;
  /** Passive points it gives (each also a weapon set point). */
  points?: number;
  spirit?: number;
  /** The reward is a pick between options. */
  choice?: boolean;
  /** The wiki files it under "Legacy" (older content). */
  legacy?: boolean;
}

export interface Campaign {
  source: string;
  built: string;
  bonuses: CampaignBonus[];
}

export const loadCampaign = () => load<Campaign>("campaign.json");
