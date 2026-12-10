// Tonight: a session plan for the time and goal a player gives, from their character, the guide
// they follow and current poe.ninja prices. The AI answers in JSON; we show it as a checklist.
import { describe, getCharacter } from "../character/store.ts";
import { formatPrice, marketList, type PriceList } from "../data/prices.ts";
import { complete } from "../ai/openrouter.ts";
import { systemPrompt } from "../ai/agent.ts";
import { getBuildState } from "../build/store.ts";
import { buildFromCode } from "../build/load.ts";
import { mainSkill, stageForLevel } from "../build/pob.ts";

export type StepKind = "run" | "sell" | "buy" | "craft" | "do";

export interface PlanStep {
  title: string;
  detail: string;
  minutes?: number;
  kind: StepKind;
}

export interface Plan {
  headline: string;
  minutes?: number;
  steps: PlanStep[];
  sell: string[];
  buy: string[];
  tip?: string;
}

const KINDS: StepKind[] = ["run", "sell", "buy", "craft", "do"];
const MIN_LISTINGS = 5;

// What each poe.ninja category means in the game, so the AI can tie prices to content to run.
const CATEGORY: Record<string, string> = {
  Currency: "currency",
  Fragments: "boss fragments and keys",
  Runes: "runes",
  SoulCores: "soul cores",
  Essences: "essences",
  Expedition: "Expedition (logbooks, artifacts)",
  Ritual: "Ritual (omens)",
  Delirium: "Delirium (distilled emotions)",
  Breach: "Breach (catalysts, splinters)",
  Abyss: "Abyss",
  UncutGems: "uncut gems",
  LineageSupportGems: "lineage support gems",
  Idols: "idols",
  Verisium: "Verisium",
  UniqueTablets: "unique tablets",
  PrecursorTablets: "precursor tablets",
};

/** A short market overview: the most valuable things per category and what's rising. */
export function marketSummary(list: PriceList, lastLeague: boolean): string {
  const price = (v: number) => formatPrice({ divine: v, exalted: Math.round(v * list.exalted * 10) / 10 });
  const byCat = new Map<string, [string, number][]>();
  const rising: [string, number, number][] = [];
  for (const [name, p] of Object.entries(list.prices)) {
    if (!CATEGORY[p.cat] || (p.n ?? 0) < MIN_LISTINGS) continue;
    const l = byCat.get(p.cat) ?? [];
    l.push([name, p.v]);
    byCat.set(p.cat, l);
    if ((p.d ?? 0) >= 30 && (p.n ?? 0) >= 20) rising.push([name, p.v, p.d ?? 0]);
  }
  const lines = [
    `Market (poe.ninja, ${list.league}${lastLeague ? ", last league: no league is running now, so these are its final prices" : ""}). 1 divine = ${Math.round(list.exalted)} exalted.`,
  ];
  for (const [cat, items] of byCat) {
    items.sort((a, b) => b[1] - a[1]);
    lines.push(`- ${CATEGORY[cat]}: ${items.slice(0, 4).map(([n, v]) => `${n} ${price(v)}`).join(", ")}`);
  }
  rising.sort((a, b) => b[2] - a[2]);
  if (rising.length) lines.push(`Rising over 7 days: ${rising.slice(0, 8).map(([n, v, d]) => `${n} ${price(v)} (+${Math.round(d)}%)`).join(", ")}`);
  return lines.join("\n");
}

/** Pulls the plan out of a reply, even with chatter or code fences around it. */
export function parsePlan(reply: string): Plan | undefined {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const p = JSON.parse(reply.slice(start, end + 1)) as Record<string, unknown>;
    const list = (v: unknown) => (Array.isArray(v) ? v.map(String).map((x) => x.trim()).filter(Boolean).slice(0, 8) : []);
    const steps = (Array.isArray(p.steps) ? p.steps : [])
      .map((x) => x as Record<string, unknown>)
      .map((x) => ({
        title: String(x.title ?? "").trim(),
        detail: String(x.detail ?? "").trim(),
        minutes: Number(x.minutes) > 0 ? Math.round(Number(x.minutes)) : undefined,
        kind: (KINDS.includes(String(x.kind) as StepKind) ? x.kind : "do") as StepKind,
      }))
      .filter((x) => x.title)
      .slice(0, 10);
    if (!p.headline || !steps.length) return undefined;
    return {
      headline: String(p.headline),
      minutes: Number(p.minutes) > 0 ? Math.round(Number(p.minutes)) : undefined,
      steps,
      sell: list(p.sell),
      buy: list(p.buy),
      tip: p.tip ? String(p.tip) : undefined,
    };
  } catch {
    return undefined;
  }
}

async function guideLine(level: number | undefined): Promise<string> {
  const state = getBuildState();
  if (!state.guide) return "";
  const guide = await buildFromCode(state.guide.code).catch(() => undefined);
  if (!guide) return "";
  const stage = guide.stages[Math.min(state.stage ?? stageForLevel(guide, level), guide.stages.length - 1)];
  return `They follow a ${[guide.ascendancy, guide.className].filter(Boolean).join(" ")} guide (main skill ${guide.mainSkill ?? mainSkill(stage) ?? "unknown"}), now at its "${stage.title}" stage.`;
}

export async function makePlan(request: string, signal?: AbortSignal): Promise<{ plan: Plan; cost: number; league?: string; lastLeague: boolean }> {
  const character = getCharacter();
  const market = await marketList().catch(() => undefined);
  const prompt = [
    `Plan my play session. What I said: "${request.slice(0, 500)}"`,
    "",
    `My character: ${describe(character)}`,
    await guideLine(character.level),
    describe(character) === "Not known yet." ? "I haven't said what I play: keep the plan general, and say what would help to know." : "",
    market ? marketSummary(market.list, market.lastLeague) : "No market prices are available right now: don't quote prices.",
    "",
    "Reply with only a JSON object:",
    '{"headline": "one sentence: the plan in short", "minutes": total, "steps": [{"title": "short imperative", "detail": "1-2 sentences: how and why", "minutes": n, "kind": "run" | "sell" | "buy" | "craft" | "do"}], "sell": ["exact item names worth selling tonight"], "buy": ["exact item names worth buying"], "tip": "one practical tip or risk"}',
    "Rules: 3-7 steps that fit the time I have, in the order to do them. Only content my character can reach at their level (campaign before maps). Use the market to choose what to farm and sell, and say why with prices. Item names in sell and buy must match the market names exactly; leave them empty if nothing fits. Path of Exile 2 only.",
  ]
    .filter((l) => l !== "")
    .join("\n");
  const { message, cost } = await complete(
    [
      { role: "system", content: await systemPrompt() },
      { role: "user", content: prompt },
    ],
    { json: true, signal },
  );
  const plan = parsePlan(message.content ?? "");
  if (!plan) throw new Error("The model's answer wasn't a plan. Try again, or pick another model in the chat settings.");
  return { plan, cost: cost ?? 0, league: market?.list.league, lastLeague: market?.lastLeague ?? false };
}
