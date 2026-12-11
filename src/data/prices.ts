// poe.ninja prices through our Worker (/api/ninja). Uses the running challenge league; between
// leagues it falls back to the last league's prices and says so.

export interface Price {
  v: number;
  n?: number;
  d?: number;
  cat: string;
  base?: string;
  /** poe.ninja's id for the item's page. */
  id?: string;
}

export interface PriceList {
  league: string;
  /** The league's name in poe.ninja's addresses. */
  slug?: string;
  updated: string;
  exalted: number;
  prices: Record<string, Price>;
}

export interface LeagueOption {
  name: string;
  hardcore?: boolean;
  last?: boolean;
}

export interface Leagues {
  current?: string;
  last?: string;
  standard: string;
  all?: LeagueOption[];
}

export interface PriceAnswer {
  name: string;
  divine: number;
  exalted: number;
  league: string;
  /** True when no league is running and this is the last league's price. */
  lastLeague: boolean;
  listings?: number;
  change?: number;
  /** Few listings: treat with care. */
  thin: boolean;
  /** The item's page on poe.ninja. */
  url?: string;
}

// poe.ninja's API categories -> the category in its page addresses (they differ for some).
const CATEGORY_PAGE: Record<string, string> = {
  Currency: "currency",
  Fragments: "fragments",
  Runes: "runes",
  SoulCores: "soul-cores",
  Essences: "essences",
  Expedition: "expedition",
  Ritual: "omens",
  Delirium: "liquid-emotions",
  Breach: "breach-catalyst",
  Abyss: "abyssal-bones",
  UncutGems: "uncut-gems",
  LineageSupportGems: "lineage-support-gems",
  Idols: "idols",
  Verisium: "verisium",
  UniqueWeapons: "unique-weapons",
  UniqueArmours: "unique-armours",
  UniqueAccessories: "unique-accessories",
  UniqueFlasks: "unique-flasks",
  UniqueJewels: "unique-jewels",
  UniqueCharms: "unique-charms",
  UniqueTablets: "unique-tablets",
  UniqueSanctumRelics: "unique-relics",
  PrecursorTablets: "precursor-tablets",
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** poe.ninja's address name for a league: given by the Worker, else worked out ("HC Runes of Aldur" -> "runesofaldurhc"). */
export function leagueSlug(list: Pick<PriceList, "league" | "slug">): string {
  if (list.slug) return list.slug;
  const name = list.league.toLowerCase();
  const hc = /^(hc|hardcore)\s+/.test(name) && name !== "hardcore";
  return name.replace(/^(hc|hardcore)\s+/, "").replace(/[^a-z0-9]/g, "") + (hc ? "hc" : "");
}

/** The item's page on poe.ninja (uniques go by name and base, "redbeak-shortsword"), e.g. https://poe.ninja/poe2/economy/runesofaldur/currency/exalted-orb. */
export function ninjaUrl(name: string, price: Pick<Price, "cat" | "id" | "base">, list: Pick<PriceList, "league" | "slug">): string | undefined {
  const category = CATEGORY_PAGE[price.cat];
  if (!category) return undefined;
  return `https://poe.ninja/poe2/economy/${leagueSlug(list)}/${category}/${price.id ?? slugify(price.base ? `${name} ${price.base}` : name)}`;
}

let leaguesP: Promise<Leagues> | undefined;
const lists = new Map<string, Promise<PriceList>>();

export function loadLeagues(): Promise<Leagues> {
  leaguesP ??= fetch("/api/ninja/leagues")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`leagues ${r.status}`))))
    .catch((e) => {
      leaguesP = undefined;
      throw e;
    });
  return leaguesP;
}

function loadList(league: string): Promise<PriceList> {
  let p = lists.get(league);
  if (!p) {
    p = fetch(`/api/ninja/prices?league=${encodeURIComponent(league)}`).then((r) =>
      r.ok ? r.json() : Promise.reject(new Error(`prices ${r.status}`)),
    );
    p.catch(() => lists.delete(league));
    lists.set(league, p);
  }
  return p;
}

const LEAGUE_KEY = "ec.league";
const leagueListeners = new Set<() => void>();

export function getSelectedLeague(): string | undefined {
  try {
    return localStorage.getItem(LEAGUE_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function setSelectedLeague(league: string | undefined): void {
  try {
    if (league) localStorage.setItem(LEAGUE_KEY, league);
    else localStorage.removeItem(LEAGUE_KEY);
  } catch {
    // Ignore storage errors (private mode / tests).
  }
  for (const fn of leagueListeners) fn();
}

export function onLeagueChange(fn: () => void): () => void {
  leagueListeners.add(fn);
  return () => leagueListeners.delete(fn);
}

/** Available league choices, falling back cleanly if the server returned the legacy shape. */
export function leagueOptions(l: Leagues): LeagueOption[] {
  if (l.all?.length) return l.all;
  const out: LeagueOption[] = [];
  if (l.current) out.push({ name: l.current });
  if (l.last && l.last !== l.current) out.push({ name: l.last, last: true });
  if (!out.some((o) => o.name === l.standard)) out.push({ name: l.standard });
  return out;
}

/** The active league to query prices for: the player's choice (auto-upgraded from an ended last league once a new league is live), else current, else last, else Standard. */
export function resolvePriceLeague(l: Leagues, chosen = getSelectedLeague()): { league: string; lastLeague: boolean } {
  const opts = leagueOptions(l);
  const hit = chosen ? opts.find((o) => o.name === chosen) : undefined;
  if (hit && !(hit.last && l.current)) return { league: hit.name, lastLeague: !!hit.last };
  if (l.current) return { league: l.current, lastLeague: false };
  if (l.last) return { league: l.last, lastLeague: true };
  return { league: l.standard, lastLeague: false };
}

/** The league players are trading in now: the player's choice (unless it's an ended last league), else current, else Standard. */
export async function tradeLeague(): Promise<string> {
  const l = await loadLeagues();
  const chosen = getSelectedLeague();
  const opts = leagueOptions(l);
  const hit = chosen ? opts.find((o) => o.name === chosen) : undefined;
  if (hit && !hit.last) return hit.name;
  return l.current ?? l.standard;
}

export function toAnswer(name: string, price: Price, list: PriceList, lastLeague: boolean): PriceAnswer {
  return {
    name,
    divine: price.v,
    exalted: Math.round(price.v * list.exalted * 10) / 10,
    league: list.league,
    lastLeague,
    listings: price.n,
    change: price.d,
    thin: price.n !== undefined && price.n < 5,
    url: ninjaUrl(name, price, list),
  };
}

/** Prices for names, from the selected (or running) league, else the last league. Unknown names are left out. */
export async function priceFor(names: string[]): Promise<PriceAnswer[]> {
  const l = await loadLeagues();
  const primary = resolvePriceLeague(l);
  const order: [string, boolean][] = [[primary.league, primary.lastLeague]];
  if (l.last && l.last !== primary.league) order.push([l.last, !l.current]);
  const out: PriceAnswer[] = [];
  const lower = (s: string) => s.toLowerCase();
  for (const name of names) {
    for (const [league, last] of order) {
      const list = await loadList(league).catch(() => undefined);
      if (!list) continue;
      const hit = list.prices[name] ? name : Object.keys(list.prices).find((k) => lower(k) === lower(name));
      if (hit) {
        out.push(toAnswer(hit, list.prices[hit], list, last));
        break;
      }
    }
  }
  return out;
}

/** The whole price list for the selected (or running) league, else the last league's, for overviews. */
export async function marketList(): Promise<{ list: PriceList; lastLeague: boolean } | undefined> {
  const l = await loadLeagues();
  const primary = resolvePriceLeague(l);
  const list = await loadList(primary.league).catch(() => undefined);
  if (list) return { list, lastLeague: primary.lastLeague };
  if (l.last && l.last !== primary.league) {
    const fallback = await loadList(l.last).catch(() => undefined);
    if (fallback) return { list: fallback, lastLeague: !l.current };
  }
  return undefined;
}

/** "3.2 div" or "45 ex", the way players say it. */
export function formatPrice(p: Pick<PriceAnswer, "divine" | "exalted">): string {
  // One decimal under 10, without a trailing ".0": "4 ex", "2.3 div".
  const short = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Number(n.toFixed(1))));
  if (p.divine >= 1) return `${short(p.divine)} div`;
  if (p.exalted >= 1) return `${short(p.exalted)} ex`;
  return "under 1 ex";
}
