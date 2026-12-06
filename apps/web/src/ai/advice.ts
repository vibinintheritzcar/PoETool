// Ask the model to explain Path of Building's ranked steps for the player's question (D30). New
// suggestions are opt-in, and each is measured with PoB before it reaches the plan; one PoB can't
// apply (an unknown gem, an unreachable passive) is left out with the reason.
import type { RealDiff } from "../data/diff.ts";
import { SLOT_NAMES, resistanceGapsFromEngine } from "../data/fromEngine.ts";
import { PART_ICON, effectsOf, headlineFor } from "../data/measured.ts";
import type { BuildView, Problem, UpgradeStep } from "../data/types.ts";
import type { EngineClient } from "../engine/client.ts";
import type { WhatIfChange, WhatIfResult } from "../engine/protocol.ts";
import { loadTreeData } from "../tree/treeData.ts";
import { ADVICE_SCHEMA, buildBrief, systemPrompt } from "./brief.ts";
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
  /** A question about the game rather than this build: general knowledge, not measured by PoB. */
  general?: boolean;
  /** The model asked for, and the one that answered (they differ with the free router). */
  model: string;
  answeredBy?: string;
  at: number;
  steps: UpgradeStep[];
  /** Ranked steps the model picked for the question, in its order, with its reason (D30). */
  explained?: { stepId: string; title: string; why: string }[];
  /** Suggestions Path of Building couldn't apply, with its reason. */
  leftOut: { title: string; reason: string }[];
}

export type AdviceStage = "context" | "model" | "check";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function readSuggestions(
  raw: unknown,
  ranked: UpgradeStep[],
): { answer: string; general: boolean; explained: NonNullable<AdviceResult["explained"]>; steps: Suggestion[] } {
  const obj = (raw ?? {}) as { topic?: unknown; answer?: unknown; order?: unknown; steps?: unknown };
  const answer = str(obj.answer);
  const general = obj.topic === "general";
  const seen = new Set<string>();
  const explained = (Array.isArray(obj.order) ? obj.order : [])
    .map((o: Record<string, unknown>) => ({ step: ranked[Number(o.step) - 1], why: str(o.why) }))
    .filter((o): o is { step: UpgradeStep; why: string } => !!o.step && !seen.has(o.step.id) && !!seen.add(o.step.id))
    .slice(0, 5)
    .map((o) => ({ stepId: o.step.id, title: o.step.title, why: o.why }));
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
  if (!answer && !steps.length && !explained.length) throw new AiError("The model's answer was empty. Ask again, or try another model.");
  return { answer, general, explained, steps };
}

function changeFor(s: Suggestion): WhatIfChange {
  if (s.kind === "gem") return { kind: "gem", skill: s.skill, add: s.add, remove: s.remove };
  if (s.kind === "passive") return { kind: "passive", node: s.passive };
  return { kind: "gear", slot: s.slot, base: s.base, mods: s.mods };
}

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
      change: r.added ? { kind: "gem", skill: r.skill, add: r.added, remove: r.removed } : undefined,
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
      change: r.node !== undefined ? { kind: "passive", id: r.node } : undefined,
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
    trade: r.base ? { type: r.base } : undefined,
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
  /** The model thinks before answering (ask it to keep that short). */
  reasoning?: boolean;
  question: string;
  /** Earlier questions and answers in this chat about the same character, oldest first (D38). */
  history?: { question: string; answer: string }[];
  character: BuildView;
  target: BuildView | null;
  problems: Problem[];
  realDiff: RealDiff | null;
  /** Path of Building's ranked steps, best first: what the model explains. */
  ranked: UpgradeStep[];
  /** Also ask for changes the ranking didn't cover. Always on when nothing is ranked. */
  suggest: boolean;
  engine: EngineClient;
  pobVersion?: string;
  signal?: AbortSignal;
  onStage?(stage: AdviceStage): void;
}

/** Earlier turns of the chat, so "and what about my gloves?" makes sense. Answers only, never steps. */
function historyText(history: AskInput["history"]): string {
  if (!history?.length) return "";
  const turns = history.map((h) => `Player: ${h.question}\nYou: ${h.answer}`).join("\n\n");
  return `\n\n## Earlier in this conversation\n${turns}`;
}

/**
 * A question with no character open: general game advice only, labelled as unchecked (D37). The
 * model gets no build facts, so it can't explain or suggest steps.
 */
export async function askGeneral(
  input: Pick<AskInput, "key" | "model" | "structured" | "free" | "reasoning" | "question" | "history" | "signal">,
): Promise<AdviceResult> {
  const { json: raw, model: answeredBy } = await chatJson({
    key: input.key,
    model: input.model,
    structured: input.structured,
    free: input.free,
    reasoning: input.reasoning,
    signal: input.signal,
    schema: ADVICE_SCHEMA,
    messages: [
      { role: "system", content: systemPrompt(false) },
      {
        role: "user",
        content: `No character is open, so there are no build facts and no ranked steps. Answer as a "general" question with an empty "order".${historyText(input.history)}\n\n## The player's question\n${input.question}`,
      },
    ],
  });
  const { answer } = readSuggestions(raw, []);
  return {
    characterId: "",
    question: input.question,
    answer,
    general: true,
    model: input.model,
    answeredBy,
    at: Date.now(),
    steps: [],
    leftOut: [],
  };
}

export async function askForAdvice(input: AskInput): Promise<AdviceResult> {
  const { character, engine } = input;
  if (!character.code) throw new AiError("AI advice needs a character opened from a Path of Building code.");

  const suggest = input.suggest || input.ranked.length === 0;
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
    ranked: input.ranked,
    suggest,
  });

  input.onStage?.("model");
  const { json: raw, model: answeredBy } = await chatJson({
    key: input.key,
    model: input.model,
    structured: input.structured,
    free: input.free,
    reasoning: input.reasoning,
    signal: input.signal,
    schema: ADVICE_SCHEMA,
    messages: [
      { role: "system", content: systemPrompt(suggest) },
      { role: "user", content: `${brief}${historyText(input.history)}\n\n## The player's question\n${input.question}` },
    ],
  });
  const { answer, general, explained, steps: found } = readSuggestions(raw, input.ranked);
  const suggestions = suggest ? found.slice(0, 3) : [];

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
  return {
    characterId: character.id,
    question: input.question,
    answer,
    general,
    model: input.model,
    answeredBy,
    at: Date.now(),
    steps,
    explained,
    leftOut,
  };
}
