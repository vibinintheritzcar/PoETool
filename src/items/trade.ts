// Links to a search on the official PoE2 trade site. We only build the link; the player's browser
// opens it. We never call or scrape the trade site (docs/data-sources.md).
import type { ParsedItem } from "./parse.ts";

const TRADE = "https://www.pathofexile.com/trade2/search/poe2";

export interface TradeQuery {
  name?: string;
  type?: string;
}

/** What to search for: uniques by name and base, other gear by base type, stackables by name. */
export function tradeQueryFor(item: ParsedItem, baseName?: string): TradeQuery | undefined {
  if (item.rarity === "Unique") return item.unidentified ? { type: item.baseType ?? baseName } : { name: item.name, type: item.baseType ?? baseName };
  if (item.rarity === "Currency" || item.rarity === "Gem") return { type: item.name };
  const type = item.baseType ?? baseName;
  return type ? { type } : undefined;
}

export function tradeUrl(league: string, q: TradeQuery): string {
  const query: Record<string, unknown> = { status: { option: "online" } };
  if (q.name) query.name = q.name;
  if (q.type) query.type = q.type;
  return `${TRADE}/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify({ query }))}`;
}
