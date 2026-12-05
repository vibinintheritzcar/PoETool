// Links to the official trade site (a permitted source: links only, nothing is read or automated).
// A link searches for the item's base type, or a unique by name, in the league the player picks.
// Mods aren't filled in: the trade site's stat ids aren't documented, so the player adds the mods
// from the step's parts box as filters (D27).

export interface TradeItem {
  /** Base type, e.g. "Ruby Ring". */
  type: string;
  /** A unique's name; rares search by base type only. */
  name?: string;
}

export const DEFAULT_LEAGUE = "Standard";
const LEAGUE_KEY = "poetool.tradeLeague";

export function readLeague(): string {
  try {
    return localStorage.getItem(LEAGUE_KEY)?.trim() || DEFAULT_LEAGUE;
  } catch {
    return DEFAULT_LEAGUE;
  }
}

export function saveLeague(league: string): void {
  try {
    if (league.trim() && league.trim() !== DEFAULT_LEAGUE) localStorage.setItem(LEAGUE_KEY, league.trim());
    else localStorage.removeItem(LEAGUE_KEY);
  } catch {
    // Unsaved: the link still works for this visit.
  }
}

export function tradeUrl(item: TradeItem, league: string): string {
  const query: Record<string, unknown> = { status: { option: "online" }, type: item.type };
  if (item.name) query.name = item.name;
  const q = encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }));
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(league.trim() || DEFAULT_LEAGUE)}?q=${q}`;
}
