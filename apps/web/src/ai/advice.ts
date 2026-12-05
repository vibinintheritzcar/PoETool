// Ask the model, then measure every suggestion with Path of Building before it reaches the plan.
// A suggestion PoB can't apply (an unknown gem, an unreachable passive) is left out with the reason.
import type { RealDiff } from "../data/diff.ts";
import { SLOT_NAMES, resistanceGapsFromEngine, statsFromEngine } from "../data/fromEngine.ts";
import { STATS } from "../data/stats.ts";
import type { BuildView, Part, Problem, StatKey, Stats, UpgradeStep } from "../data/types.ts";
import type { EngineClient } from "../engine/client.ts";
import type { WhatIfChange, WhatIfResult } from "../engine/protocol.ts";
import { loadTreeData } from "../tree/treeData.ts";
import { ADVICE_SCHEMA, SYSTEM_PROMPT, buildBrief } from "./brief.ts";
import { AiError, chatJson } from "./openrouter.ts";

interface Suggestion {
  kind: "gem" | "passive" | "gear";
  title: string;
  why: string;
  skill: string;
  add: string;
  remove: string;
  passive: string;
  slot: string;
  base: string;
  mods: string[];
}

export interface AdviceResult {
  /** Which character this advice is for (BuildView.id). */
  characterId: string;
  question: string;
  answer: string;
  /** The model asked for, and the one that answered (they differ with the free router). */
  model: string;
  answeredBy?: string;
  at: number;
  steps: UpgradeStep[];
  /** Suggestions Path of Building couldn't apply, with its reason. */
  leftOut: { title: string; reason: string }[];
}

export type AdviceStage = "context" | "model" | "check";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function readSuggestions(raw: unknown): { answer: string; steps: Suggestion[] } {
  const obj = (raw ?? {}) as { answer?: unknown; steps?: unknown };
  const answer = str(obj.answer);
  const steps = (Array.isArray(obj.steps) ? obj.steps : [])
    .map((s: Record<string, unknown>) => ({
      kind: s.kind as Suggestion["kind"],
      title: str(s.title),
      why: str(s.why),
      skill: str(s.skill),
      add: str(s.add),
      remove: str(s.remove),
      passive: str(s.passive),
      slot: str(s.slot),
      base: str(s.base),
      mods: Array.isArray(s.mods) ? s.mods.map(str).filter(Boolean) : [],
    }))
    .filter((s) => ["gem", "passive", "gear"].includes(s.kind) && s.title)
    .slice(0, 5);
  if (!answer && !steps.length) throw new AiError("The model's answer was empty. Ask again, or try another model.");
  return { answer, steps };
}

function changeFor(s: Suggestion): WhatIfChange {
  if (s.kind === "gem") return { kind: "gem", skill: s.skill, add: s.add, remove: s.remove };
  if (s.kind === "passive") return { kind: "passive", node: s.passive };
  return { kind: "gear", slot: s.slot, base: s.base, mods: s.mods };
}

/** Stat changes worth showing: anything that moved by at least half a point. */
function effectsOf(r: WhatIfResult): { before: Stats; after: Stats; effects: Stats } {
  const before = statsFromEngine(r.before);
  const after = statsFromEngine(r.after);
  const effects: Stats = {};
  for (const k of Object.keys(STATS) as StatKey[]) {
    const d = (after[k] ?? 0) - (before[k] ?? 0);
    if (Math.abs(d) >= 0.5) effects[k] = d;
  }
  return { before, after, effects };
}

const ELEMENT = { fire: "fire", cold: "cold", lightning: "lightning", chaos: "chaos" } as const;

/** The one change that matters most, for the step's compact line. */
function headlineFor(before: Stats, effects: Stats): string {
  for (const k of ["fire", "cold", "lightning"] as const) {
    const d = effects[k] ?? 0;
    if (d > 0) return `+${Math.round(d)}% ${ELEMENT[k]} res`;
  }
  const rel = (k: StatKey) => ((effects[k] ?? 0) / Math.max(before[k] ?? 0, 1)) * 100;
  const options = [
    { pct: rel("dps"), text: "damage" },
    { pct: rel("toughness"), text: "toughness" },
    { pct: rel("life"), text: "life" },
    { pct: rel("es"), text: "energy shield" },
  ].sort((a, b) => b.pct - a.pct);
  const best = options[0];
  if (best && best.pct >= 0.5) return `+${Math.round(best.pct)}% ${best.text}`;
  const chaos = effects.chaos ?? 0;
  if (chaos > 0) return `+${Math.round(chaos)}% chaos res`;
  return "No gain measured";
}

const PART_ICON: Record<string, Part["icon"]> = { "Ring 1": "ring", "Ring 2": "ring", "Ring 3": "ring", Amulet: "amulet" };

function stepFrom(s: Suggestion, r: WhatIfResult, index: number, ctxStats: Map<string, string[]>): UpgradeStep {
  const { before, after, effects } = effectsOf(r);
  const base: Omit<UpgradeStep, "parts" | "checkNote"> = {
    id: `ai-${Date.now().toString(36)}-${index}`,
    kind: s.kind,
    title: s.title,
    why: s.why,
    effects,
    measurement: { before, after, resistanceGaps: resistanceGapsFromEngine(r.after) },
    headline: headlineFor(before, effects),
    source: "ai",
  };
  if (s.kind === "gem") {
    return {
      ...base,
      touches: r.skill,
      parts: [
        {
          qty: 1,
          name: r.added ?? s.add,
          lines: [`Support for ${r.skill ?? s.skill}`, r.removed ? `Replaces ${r.removed}` : "Uses a free support socket"],
          tone: "gem",
          icon: "gem",
        },
      ],
      checkNote: `Measured in Path of Building with the support at its usual level on ${r.skill ?? "your main skill"}.`,
    };
  }
  if (s.kind === "passive") {
    const cost = r.cost ?? 1;
    return {
      ...base,
      passiveTarget: r.node,
      parts: [
        {
          qty: cost,
          name: "Passive points",
          lines: [cost > 1 ? `${cost - 1} on the way, then ${r.name}` : `Straight onto ${r.name}`],
          tone: "passive",
          icon: "points",
        },
        { qty: 1, name: r.name ?? s.passive, lines: ctxStats.get(r.name ?? "") ?? [], tone: "passive", icon: "notable" },
      ],
      checkNote: `Measured in Path of Building with all ${cost} passive${cost === 1 ? "" : "s"} on the path allocated.`,
    };
  }
  const slot = SLOT_NAMES[r.slot ?? s.slot] ?? r.slot ?? s.slot;
  const unread = r.unknown ?? [];
  return {
    ...base,
    touches: slot,
    parts: [
      {
        qty: 1,
        name: `${r.base ?? "Rare item"}, ${slot.toLowerCase()}`,
        lines: s.mods,
        tone: "rare",
        icon: PART_ICON[r.slot ?? ""] ?? "body",
      },
    ],
    checkNote:
      `Measured in Path of Building as a rare ${r.base ?? "item"} with exactly these mods${r.replaces ? `, in place of ${r.replaces}` : ""}.` +
      (unread.length ? ` It couldn't read: ${unread.join("; ")}.` : ""),
  };
}

export interface AskInput {
  key: string;
  model: string;
  /** The model follows JSON schemas exactly (otherwise JSON mode). */
  structured: boolean;
  free: boolean;
  question: string;
  character: BuildView;
  target: BuildView | null;
  problems: Problem[];
  realDiff: RealDiff | null;
  engine: EngineClient;
  pobVersion?: string;
  signal?: AbortSignal;
  onStage?(stage: AdviceStage): void;
}

export async function askForAdvice(input: AskInput): Promise<AdviceResult> {
  const { character, engine } = input;
  if (!character.code) throw new AiError("AI advice needs a character opened from a Path of Building code.");

  input.onStage?.("context");
  const [ctx, tree] = await Promise.all([engine.call("adviceContext", character.code), loadTreeData().catch(() => null)]);
  const brief = buildBrief({
    character,
    target: input.target,
    problems: input.problems,
    realDiff: input.realDiff,
    ctx,
    tree,
    pobVersion: input.pobVersion,
  });

  input.onStage?.("model");
  const { json: raw, model: answeredBy } = await chatJson({
    key: input.key,
    model: input.model,
    structured: input.structured,
    free: input.free,
    signal: input.signal,
    schema: ADVICE_SCHEMA,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `${brief}\n\n## The player's question\n${input.question}` },
    ],
  });
  const { answer, steps: suggestions } = readSuggestions(raw);

  input.onStage?.("check");
  const ctxStats = new Map([...ctx.notables, ...ctx.keystones].map((n) => [n.name, n.stats] as const));
  const steps: UpgradeStep[] = [];
  const leftOut: AdviceResult["leftOut"] = [];
  for (const [i, s] of suggestions.entries()) {
    try {
      const r = await engine.call("whatIf", character.code, changeFor(s));
      steps.push(stepFrom(s, r, i, ctxStats));
    } catch (err) {
      leftOut.push({ title: s.title, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return { characterId: character.id, question: input.question, answer, model: input.model, answeredBy, at: Date.now(), steps, leftOut };
}
