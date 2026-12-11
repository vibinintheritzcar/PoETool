// poe.ninja PoE2 prices, collected into one small list per league and cached at the edge.
// poe.ninja gives values in Divine Orbs; we also give the Exalted Orb rate so the app can show both.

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
  const res = await fetch(url, { headers: UA, cf: { cacheEverything: true, cacheTtl: 300 } });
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

export async function prices(league: string): Promise<PriceList> {
  const q = (type: string) => `league=${encodeURIComponent(league)}&type=${type}`;
  const exchange = EXCHANGE.map((type) =>
    getJson<{
      core: { rates: { exalted?: number } };
      lines: { id: string; primaryValue: number; volumePrimaryValue?: number; sparkline?: { totalChange?: number } }[];
      items: { id: string; name: string; category: string; detailsId?: string }[];
    }>(`${BASE}/economy/exchange/current/overview?${q(type)}`).catch(() => undefined),
  );
  const stash = STASH.map((type) =>
    getJson<{
      lines: { name: string; baseType?: string; primaryValue: number; listingCount?: number; corrupted?: boolean; sparkLine?: { totalChange?: number }; category?: string; detailsId?: string }[];
    }>(`${BASE}/economy/stash/current/item/overview?${q(type)}`).catch(() => undefined),
  );
  // The league's name in poe.ninja's page addresses, for links to an item's page.
  const slug = getJson<{ economyLeagues: IndexLeague[]; oldEconomyLeagues: IndexLeague[] }>(`${BASE}/data/index-state`)
    .then((s) => [...s.economyLeagues, ...s.oldEconomyLeagues].find((l) => l.name === league)?.url)
    .catch(() => undefined);
  const [ex, st] = await Promise.all([Promise.all(exchange), Promise.all(stash)]);

  const out: Record<string, Price> = {};
  let exalted = 0;
  const round = (n: number) => Math.round(n * 10000) / 10000;
  ex.forEach((data, i) => {
    if (!data) return;
    exalted ||= data.core?.rates?.exalted ?? 0;
    const items = new Map(data.items.map((it) => [it.id, it]));
    for (const line of data.lines) {
      const item = items.get(line.id);
      const name = item?.name;
      if (!name || out[name]) continue;
      out[name] = {
        v: round(line.primaryValue),
        n: line.volumePrimaryValue ? Math.round(line.volumePrimaryValue) : undefined,
        d: line.sparkline?.totalChange,
        cat: EXCHANGE[i],
        ...(item.detailsId ? { id: item.detailsId } : {}),
      };
    }
  });
  st.forEach((data, i) => {
    if (!data) return;
    for (const line of data.lines) {
      // Keep the uncorrupted price when both are listed.
      if (out[line.name] && line.corrupted) continue;
      out[line.name] = {
        v: round(line.primaryValue),
        n: line.listingCount,
        d: line.sparkLine?.totalChange,
        cat: STASH[i],
        base: line.baseType,
        ...(line.detailsId ? { id: line.detailsId } : {}),
      };
    }
  });
  const url = await slug;
  return { league, ...(url ? { slug: url } : {}), updated: new Date().toISOString(), exalted, prices: out };
}
