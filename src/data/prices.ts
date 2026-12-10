// poe.ninja prices through our Worker (/api/ninja). Uses the running challenge league; between
// leagues it falls back to the last league's prices and says so.

export interface Price {
  v: number;
  n?: number;
  d?: number;
  cat: string;
  base?: string;
}

export interface PriceList {
  league: string;
  updated: string;
  exalted: number;
  prices: Record<string, Price>;
}

export interface Leagues {
  current?: string;
  last?: string;
  standard: string;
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

/** The league players are trading in now: the challenge league, or Standard between leagues. */
export async function tradeLeague(): Promise<string> {
  const l = await loadLeagues();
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
  };
}

/** Prices for names, from the running league, else the last league. Unknown names are left out. */
export async function priceFor(names: string[]): Promise<PriceAnswer[]> {
  const l = await loadLeagues();
  const order: [string, boolean][] = l.current ? [[l.current, false]] : [];
  if (l.last) order.push([l.last, !l.current]);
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

/** The whole price list players trade in now (else the last league's), for overviews. */
export async function marketList(): Promise<{ list: PriceList; lastLeague: boolean } | undefined> {
  const l = await loadLeagues();
  if (l.current) {
    const list = await loadList(l.current).catch(() => undefined);
    if (list) return { list, lastLeague: false };
  }
  if (!l.last) return undefined;
  const list = await loadList(l.last).catch(() => undefined);
  return list ? { list, lastLeague: !l.current } : undefined;
}

/** "3.2 div" or "45 ex", the way players say it. */
export function formatPrice(p: Pick<PriceAnswer, "divine" | "exalted">): string {
  // One decimal under 10, without a trailing ".0": "4 ex", "2.3 div".
  const short = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Number(n.toFixed(1))));
  if (p.divine >= 1) return `${short(p.divine)} div`;
  if (p.exalted >= 1) return `${short(p.exalted)} ex`;
  return "under 1 ex";
}
