// poe.ninja PoE2 prices, collected into one small list per league and cached at the edge.
// Normalize each feed from its primary currency to Divines before returning prices.

const BASE = "https://poe.ninja/poe2/api";
const UA = { "User-Agent": "Exile Companion (https://poe2.ritzcar.dev)" };
export const PRICE_TTL = 60 * 15;
export const LEAGUE_TTL = 60 * 60;

// Categories traded on the currency exchange, and those listed as items in stash tabs.
const EXCHANGE = [
  "Currency", "Fragments", "Runes", "SoulCores", "Essences", "Expedition", "Ritual", "Delirium",
  "Breach", "Abyss", "UncutGems", "LineageSupportGems", "Idols", "Verisium",
];
const STASH = [
  "UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueJewels",
  "UniqueCharms", "UniqueTablets", "UniqueSanctumRelics", "PrecursorTablets",
];

export interface Price {
  /** Value in Divine Orbs. */
  v: number;
  /** Listings or trade volume behind the price; low means unreliable. */
  n?: number;
  /** Seven-day change in percent. */
  d?: number;
  cat: string;
  base?: string;
  /** poe.ninja's id for the item's page ("exalted-orb"). */
  id?: string;
}

export interface PriceList {
  league: string;
  /** The league's name in poe.ninja's addresses ("runesofaldur"). */
  slug?: string;
  updated: string;
  /** Exalted Orbs per Divine Orb. */
  exalted: number;
  prices: Record<string, Price>;
}

export interface LeagueOption {
  name: string;
  hardcore?: boolean;
  last?: boolean;
}

export interface Leagues {
  /** The challenge league, if one is running. */
  current?: string;
  /** The most recent league poe.ninja still prices. */
  last?: string;
  standard: string;
  /** All selectable non-private leagues poe.ninja lists. */
  all: LeagueOption[];
}

interface IndexLeague {
  name: string;
  url?: string;
  hardcore: boolean;
  indexed: boolean;
  isPrivate: boolean;
}

async function getJson<T>(url: string): Promise<T> {
  const options = { headers: UA, cf: { cacheEverything: true, cacheTtl: 300 } };
  const res = await fetch(url, options);
  if (!res.ok || !(res.headers.get("Content-Type") ?? "").includes("json")) throw new Error(`poe.ninja ${res.status}`);
  return res.json() as Promise<T>;
}

export async function leagues(): Promise<Leagues> {
  const state = await getJson<{ economyLeagues: IndexLeague[]; oldEconomyLeagues: IndexLeague[] }>(`${BASE}/data/index-state`);
  const softcore = (l: IndexLeague) => !l.hardcore && !l.isPrivate;
  const current = state.economyLeagues.find((l) => softcore(l) && l.name !== "Standard");
  const last = state.oldEconomyLeagues.find((l) => softcore(l) && l.indexed);
  const seen = new Set<string>();
  const all: LeagueOption[] = [];
  const add = (name: string, hardcore?: boolean, isLast?: boolean) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    all.push({ name, ...(hardcore ? { hardcore: true } : {}), ...(isLast ? { last: true } : {}) });
  };
  for (const l of state.economyLeagues) {
    if (!l.isPrivate && l.name !== "Standard") add(l.name, l.hardcore);
  }
  for (const l of state.oldEconomyLeagues.filter((x) => !x.isPrivate && x.indexed).slice(0, 2)) {
    add(l.name, l.hardcore, true);
  }
  add("Standard");
  return { current: current?.name, last: last?.name, standard: "Standard", all };
}

interface MarketCore {
  primary: string;
  /** Units of the named currency per one primary unit. */
  rates?: Record<string, number>;
}

const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export async function prices(league: string): Promise<PriceList> {
  const q = (type: string) => `league=${encodeURIComponent(league)}&type=${type}`;
  const exchange = EXCHANGE.map((type) =>
    getJson<{
      core: MarketCore;
      lines: { id: string; primaryValue: number; volumePrimaryValue?: number; sparkline?: { totalChange?: number } }[];
      items: { id: string; name: string; category: string; detailsId?: string }[];
    }>(`${BASE}/economy/exchange/current/overview?${q(type)}`).catch(() => undefined),
  );
  const stash = STASH.map((type) =>
    getJson<{
      core: MarketCore;
      lines: { name: string; baseType?: string; primaryValue: number; listingCount?: number; corrupted?: boolean; sparkLine?: { totalChange?: number }; category?: string; detailsId?: string }[];
    }>(`${BASE}/economy/stash/current/item/overview?${q(type)}`).catch(() => undefined),
  );
  // The league's name in poe.ninja's page addresses, for links to an item's page.
  const slug = getJson<{ economyLeagues: IndexLeague[]; oldEconomyLeagues: IndexLeague[] }>(`${BASE}/data/index-state`)
    .then((s) => [...s.economyLeagues, ...s.oldEconomyLeagues].find((l) => l.name === league)?.url)
    .catch(() => undefined);
  const [ex, st] = await Promise.all([Promise.all(exchange), Promise.all(stash)]);

  const out: Record<string, Price> = {};
  const currency = ex[0];
  if (!currency?.core?.primary) throw new Error("Currency prices unavailable");

  // Currency rows quote the cost of one orb in primary units. The core rates use
  // the inverse convention. Prefer the actual row so each reference orb is exact.
  function primaryCost(id: string): number | undefined {
    if (currency?.core.primary === id) return 1;
    const quote = currency?.lines.find((line) => line.id === id)?.primaryValue;
    if (positive(quote)) return quote;
    const rate = currency?.core.rates?.[id];
    return positive(rate) ? 1 / rate : undefined;
  }
  const divineCost = primaryCost("divine");
  const exaltedCost = primaryCost("exalted");
  if (!positive(divineCost) || !positive(exaltedCost)) throw new Error("Currency conversion unavailable");
  const exalted = divineCost / exaltedCost;

  const divineMultiplier = (core: MarketCore | undefined): number | undefined => {
    if (!core?.primary) return undefined;
    const cost = primaryCost(core.primary);
    if (positive(cost)) return cost / divineCost;
    return core.rates?.divine;
  };

  ex.forEach((data, i) => {
    const multiplier = divineMultiplier(data?.core);
    if (!data || !positive(multiplier)) return;
    const items = new Map(data.items.map((it) => [it.id, it]));
    for (const line of data.lines) {
      const item = items.get(line.id);
      const name = item?.name;
      if (!name || out[name] || !positive(line.primaryValue)) continue;
      out[name] = {
        v: line.primaryValue * multiplier,
        n: line.volumePrimaryValue ? Math.round(line.volumePrimaryValue) : undefined,
        d: line.sparkline?.totalChange,
        cat: EXCHANGE[i],
        ...(item.detailsId ? { id: item.detailsId } : {}),
      };
    }
  });
  st.forEach((data, i) => {
    const multiplier = divineMultiplier(data?.core);
    if (!data || !positive(multiplier)) return;
    for (const line of data.lines) {
      // Keep the uncorrupted price when both are listed.
      if (!positive(line.primaryValue) || (out[line.name] && line.corrupted)) continue;
      out[line.name] = {
        v: line.primaryValue * multiplier,
        n: line.listingCount,
        d: line.sparkLine?.totalChange,
        cat: STASH[i],
        base: line.baseType,
        ...(line.detailsId ? { id: line.detailsId } : {}),
      };
    }
  });
  if (!Object.keys(out).length) throw new Error("Market prices unavailable");
  const url = await slug;
  return { league, ...(url ? { slug: url } : {}), updated: new Date().toISOString(), exalted, prices: out };
}
