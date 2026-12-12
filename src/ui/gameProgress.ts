// Applies what the overlay read from the game's log (D22) to the app's stores. Lives with the UI
// because it reads and writes the real localStorage stores; the logic is in src/build/gameProgress.ts.
import { areaText, classOf, gameLoadout, gameNodes, gameTicks, readGameProgress } from "../build/gameProgress.ts";
import { loadTree, treeIds } from "../build/load.ts";
import { getBuildState, setBuildState } from "../build/store.ts";
import { getCharacter, updateCharacter } from "../character/store.ts";
import { cardChange } from "../tree/levelNudge.ts";
import { updateTreeState } from "../tree/store.ts";

let running = Promise.resolve();

/** Takes one progress detail in. Runs one at a time; details for another character are ignored. */
export function applyGameProgress(detail: unknown): Promise<void> {
  running = running.then(() => apply(detail)).catch((e) => console.warn("game progress", e));
  return running;
}

async function apply(detail: unknown) {
  const p = readGameProgress(detail);
  if (!p?.name) return;
  const card = getCharacter();
  // The card's character only: an alt's passives don't tick the guide (the level-up offers to switch).
  if (cardChange(card, { name: p.name, class: p.class ?? "", level: p.level ?? card.level ?? 1 }).other) return;

  const place = areaText(p.area);
  // A "Where" the player wrote with more detail ("Maps tier 12") stays while it still fits.
  if (place && !(card.progress ?? "").toLowerCase().startsWith(place.toLowerCase())) updateCharacter({ progress: place });

  if (!p.passives.length && !p.complete) return;
  const [ids, tree] = await Promise.all([treeIds(), loadTree()]);
  const { nodes, ascNodes } = gameNodes(p.passives, ids, tree.nodes);
  const ticks = gameTicks(getBuildState(), p.name, [...nodes, ...ascNodes], p.complete === true);
  if (ticks) setBuildState(ticks);
  // Only a whole tree makes a loadout: half a tree would look like a broken one.
  if (p.complete) updateTreeState((s) => gameLoadout(s, p.name!, classOf(p.class, ids), nodes, ascNodes));
}
