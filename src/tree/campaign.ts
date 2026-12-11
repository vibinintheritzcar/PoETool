import type { CampaignBonus } from "../data/wikiSnapshot.ts";

/** The most quest points the tree counts. */
export const MAX_QUEST_POINTS = 24;

export interface CampaignTotals {
  taken: number;
  points: number;
  spirit: number;
}

/** What the ticked campaign bonuses add up to. */
export function campaignTotals(bonuses: readonly CampaignBonus[], ticked: readonly string[]): CampaignTotals {
  const set = new Set(ticked);
  let taken = 0;
  let points = 0;
  let spirit = 0;
  for (const b of bonuses) {
    if (!set.has(b.id)) continue;
    taken++;
    points += b.points ?? 0;
    spirit += b.spirit ?? 0;
  }
  return { taken, points: Math.min(points, MAX_QUEST_POINTS), spirit };
}

/** Bonuses in the wiki's order, grouped by act (or interlude) heading. */
export function campaignGroups(bonuses: readonly CampaignBonus[]): { group: string; legacy: boolean; bonuses: CampaignBonus[] }[] {
  const out: { group: string; legacy: boolean; bonuses: CampaignBonus[] }[] = [];
  for (const b of bonuses) {
    let g = out.find((x) => x.group === b.group && x.legacy === !!b.legacy);
    if (!g) out.push((g = { group: b.group, legacy: !!b.legacy, bonuses: [] }));
    g.bonuses.push(b);
  }
  return out;
}

/** Toggles one bonus, keeping only ids the list knows. */
export function toggleCampaign(bonuses: readonly CampaignBonus[], ticked: readonly string[], id: string): string[] {
  const set = new Set(ticked);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  return bonuses.filter((b) => set.has(b.id)).map((b) => b.id);
}
