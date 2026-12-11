// The level-up nudge (D19, roadmap item 5): when the character's level goes up, "1 new passive
// point: take Brutal (via 2), then Smash", and whether the guide turns here (a new stage, an
// ascendancy trial, a keystone), which may ask the chat what to change.
import type { Build } from "../build/pob.ts";
import type { Character } from "../character/store.ts";
import { CLASSES, type TreeGraph } from "./graph.ts";
import { ascendancyPointsAt, guideAt, routeSteps, stageAt, type GuideRoute } from "./route.ts";

export interface NudgeStep {
  id: number;
  name: string;
  keystone: boolean;
  /** The level the guide takes it at. */
  level: number;
  /** Travel passives on the way. */
  via: number;
}

export interface Nudge {
  from: number;
  to: number;
  /** Passive points the levels gave (quest points come from quests, not levels). */
  points: number;
  /** The guide's next steps due by this level (or the very next one). Empty without a guide. */
  take: NudgeStep[];
  /** Where the guide changes direction at this level-up, in words. Empty when it doesn't. */
  turns: string[];
}

export interface NudgeGuide {
  build: Pick<Build, "stages">;
  route: GuideRoute;
  graph: TreeGraph;
  /** The player's own passives. */
  mine: ReadonlySet<number>;
}

export function levelNudge(from: number, to: number, guide?: NudgeGuide): Nudge {
  const nudge: Nudge = { from, to, points: Math.max(0, to - from), take: [], turns: [] };
  if (!guide) return nudge;
  const { build, route, graph, mine } = guide;
  const at = guideAt(route, build, graph, to, mine, { nextCount: 80 });
  const steps = routeSteps(graph, at.next, 6).map((s) => {
    const node = graph.nodes.get(s.goal);
    return { id: s.goal, name: node?.name ?? `Passive ${s.goal}`, keystone: node?.kind === "k", level: s.level, via: s.ids.length - 1 };
  });
  const due = steps.filter((s) => s.level <= to);
  nudge.take = (due.length ? due : steps).slice(0, 3);

  const before = stageAt(build.stages, from);
  if (at.stage !== before && build.stages.length > 1) {
    nudge.turns.push(`the guide's next stage starts: ${build.stages[at.stage]?.title ?? `stage ${at.stage + 1}`}`);
  }
  const asc = ascendancyPointsAt(to) - ascendancyPointsAt(from);
  if (asc > 0) nudge.turns.push(`an ascendancy trial is due about now (${asc} more ascendancy points)`);
  for (const s of nudge.take) if (s.keystone && s.level <= to && s.level > from) nudge.turns.push(`the guide takes the keystone ${s.name}`);
  return nudge;
}

/** "1 new passive point: take Brutal (via 2 passives), then Smash." */
export function nudgeText(n: Nudge): string {
  const pts = `${n.points} new passive point${n.points === 1 ? "" : "s"}`;
  if (!n.take.length) return `${pts}.`;
  const names = n.take.map((s) => (s.via > 0 ? `${s.name} (via ${s.via} passive${s.via === 1 ? "" : "s"})` : s.name));
  const due = n.take[0].level <= n.to;
  return `${pts}: ${due ? "take" : `next, at level ${n.take[0].level},`} ${names.join(", then ")}.`;
}

/** What to ask the chat at a turning point. It looks the rest up with its tools. */
export function turnQuestion(n: Nudge, who?: string): string {
  return (
    `I just reached level ${n.to}${who ? ` on ${who}` : ""}, and ${n.turns.join("; ")}. ` +
    `Check my character, my guide's step and my passive tree, and tell me in a few short lines what to change now: passives, gems and gear.`
  );
}

/** A level-up the overlay read from the game's log. */
export interface LogLevelUp {
  name: string;
  /** The class, or the ascendancy once the character has one. */
  class: string;
  level: number;
}

/**
 * What a logged level-up changes on the character card. Another character than the card's (the
 * player is on an alt) changes nothing: `other` says so.
 */
export function cardChange(card: Character, up: LogLevelUp): { change?: Partial<Character>; other?: boolean } {
  if (card.name && card.name.toLowerCase() !== up.name.toLowerCase()) return { other: true };
  const change: Partial<Character> = { level: up.level };
  if (!card.name) change.name = up.name;
  if (CLASSES.includes(up.class)) {
    if (!card.class) change.class = up.class;
  } else if (up.class && card.ascendancy !== up.class) {
    change.ascendancy = up.class;
  }
  return { change };
}
