// The factual summary of a character (and target) that AI advice reads. Everything in it comes
// from Path of Building's engine or the passive tree catalogue; nothing is guessed.
import type { RealDiff } from "../data/diff.ts";
import { pobSlot } from "../data/fromEngine.ts";
import { RESISTS, formatStat, resistanceGap } from "../data/stats.ts";
import type { BuildView, Problem, StatKey } from "../data/types.ts";
import type { AdviceContext } from "../engine/protocol.ts";
import type { TreeData } from "../tree/TreeView.tsx";

const MAX_SUPPORTS = 5;

function statLine(b: BuildView): string {
  const s = b.stats;
  const n = (k: StatKey) => formatStat(k, s[k]);
  const resistances = RESISTS.map((key) => {
    const gap = resistanceGap(key, s[key], b.resistanceGaps);
    return `${key} ${n(key)}${gap === undefined ? "" : ` (${gap} percentage points to cap)`}`;
  });
  return [
    `Damage per second (PoB Combined DPS): ${n("dps")}`,
    `Life: ${n("life")}`,
    `Energy shield: ${n("es")}`,
    `Mana: ${n("mana")}`,
    `Toughness (PoB Effective Hit Pool): ${n("toughness")}`,
    `Resistances: ${resistances.join(", ")}`,
  ].join("\n");
}

function identity(b: BuildView): string {
  const cls = b.ascendancy ? `${b.ascendancy} (${b.className})` : `${b.className}, no ascendancy yet`;
  return `Level ${b.level} ${cls}. Main skill: ${b.mainSkill ?? "none set"}.`;
}

function skillsBlock(b: BuildView): string {
  if (!b.skills?.length) return "No skill gems listed.";
  return b.skills
    .map((g) => {
      const tags = [g.main ? "main skill" : "", g.note ?? "", `${g.supports.length}/${MAX_SUPPORTS} supports`].filter(Boolean).join(", ");
      return `- ${g.skill} (${tags}): ${g.supports.length ? g.supports.join(", ") : "no supports"}`;
    })
    .join("\n");
}

function gearBlock(b: BuildView): string {
  if (!b.gear?.length) return "No gear listed.";
  return b.gear
    .map((g) => {
      const what = g.rarity === "unique" ? `${g.name} (unique ${g.base})` : `${g.base} (${g.rarity})`;
      return `- ${pobSlot(g.slot)}: ${what}${g.mods.length ? `: ${g.mods.join("; ")}` : ""}`;
    })
    .join("\n");
}

function notableNames(ids: number[], tree: TreeData | null): string[] {
  if (!tree) return [];
  const byId = new Map(tree.nodes.map((n) => [n.id, n]));
  return ids
    .map((id) => byId.get(id))
    .filter((n) => n && (n.k === "notable" || n.k === "keystone"))
    .map((n) => `${n!.n}${n!.k === "keystone" ? " (keystone)" : ""}${n!.a ? ` (${n!.a} ascendancy)` : ""}`);
}

export interface BriefInput {
  character: BuildView;
  target: BuildView | null;
  problems: Problem[];
  realDiff: RealDiff | null;
  ctx: AdviceContext;
  tree: TreeData | null;
  pobVersion?: string;
}

export function buildBrief({ character, target, problems, realDiff, ctx, tree, pobVersion }: BriefInput): string {
  const out: string[] = [];
  out.push(`Game: Path of Exile 2. Every number below was calculated by Path of Building${pobVersion ? ` ${pobVersion}` : ""} for this exact character.`);

  out.push(`\n## The player's character\n${identity(character)}\n${statLine(character)}`);
  if (problems.length) out.push(`Problems found: ${problems.map((p) => p.title).join("; ")}.`);
  out.push(`Passive points allocated: ${ctx.pointsUsed}.`);
  if (ctx.taken.length) {
    out.push(`Notables and keystones already allocated:\n${ctx.taken.map((t) => `- ${t.name}${t.kind === "Keystone" ? " (keystone)" : ""}: ${t.stats.join(" / ")}`).join("\n")}`);
  }
  out.push(`\n### Skills (a skill holds at most ${MAX_SUPPORTS} supports; each support gem can be used only once across all skills)\n${skillsBlock(character)}`);
  out.push(`\n### Gear (Path of Building slot names)\n${gearBlock(character)}`);

  out.push("\n## Options Path of Building found for this character");
  out.push(
    `Notables within reach (number = passive points needed, including the path):\n${ctx.notables
      .map((n) => `- ${n.name} (${n.cost})${n.ascendancy ? ` [${n.ascendancy} ascendancy]` : ""}: ${n.stats.join(" / ")}`)
      .join("\n")}`,
  );
  if (ctx.keystones.length) {
    out.push(`Keystones within reach:\n${ctx.keystones.map((k) => `- ${k.name} (${k.cost}): ${k.stats.join(" / ")}`).join("\n")}`);
  }
  out.push(`Supports that work with ${ctx.mainSkill ?? "the main skill"} and aren't used yet: ${ctx.supports.join(", ") || "none"}.`);

  if (target) {
    out.push(`\n## The build the player is aiming for: ${target.name}\n${identity(target)}\n${statLine(target)}`);
    out.push(`\n### Its skills\n${skillsBlock(target)}`);
    out.push(`\n### Its gear\n${gearBlock(target)}`);
    if (realDiff?.passives?.missing.length) {
      const names = notableNames(realDiff.passives.missing, tree?.version === target.treeVersion ? tree : null);
      out.push(`Passives it has that the player doesn't: ${realDiff.passives.missing.length} in total${names.length ? `, including ${names.join(", ")}` : ""}.`);
    }
  }
  return out.join("\n");
}

export const SYSTEM_PROMPT = `You advise Path of Exile 2 players inside POETool, a build planner. Players are guildmates, often not experts. Answer the player's question about their character using the facts given, and give concrete changes they can make now.

Return JSON matching the schema:
- "answer": 2 to 4 short sentences in plain language that answer the question directly. No markdown, no headings, no lists.
- "steps": 1 to 5 changes, most helpful first. Resistances below the cap come before damage.

Each step is exactly one change:
- kind "gem": add one support gem to one skill. "add" is the support's exact name from "Supports that work with". "skill" is the skill's exact name. A skill holds at most 5 supports: if it has 5, set "remove" to the support it replaces; otherwise "remove" is "".
- kind "passive": allocate one notable or keystone from "within reach", by its exact name, in "passive". The path to it is included automatically. Ascendancy passives cost ascendancy points, which come from trials; mention that in "why".
- kind "gear": replace the item in one slot ("slot" is the Path of Building slot name from the gear list) with an item that has the mods in "mods". List the replacement's complete mods, including anything worth keeping from the current item such as resistances, as Path of Building mod lines like "+40% to Fire Resistance" or "+80 to maximum Life". Use values a player can find or buy at the character's level. "base" is a base type name, or "" to keep the current base.

Rules:
- Use names exactly as given. Don't invent gems, passives or unique items.
- "title": a short instruction, like "Add Concentrated Area to Snap", "Take Dampening Shield", or "Get a ring with life and fire resistance".
- "why": one or two sentences on what it fixes or improves for this character, in plain words.
- Fields that don't apply to a step's kind are "" (or [] for "mods").
- Don't state numbers you can't see; the app measures each step with Path of Building.

Reply with only the JSON object, shaped like this:
{"answer": "...", "steps": [{"kind": "gem", "title": "...", "why": "...", "skill": "...", "add": "...", "remove": "", "passive": "", "slot": "", "base": "", "mods": []}]}`;

/** The answer's shape. Strict mode needs every field required, so unused fields are "" or []. */
export const ADVICE_SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["gem", "passive", "gear"] },
          title: { type: "string" },
          why: { type: "string" },
          skill: { type: "string" },
          add: { type: "string" },
          remove: { type: "string" },
          passive: { type: "string" },
          slot: { type: "string" },
          base: { type: "string" },
          mods: { type: "array", items: { type: "string" } },
        },
        required: ["kind", "title", "why", "skill", "add", "remove", "passive", "slot", "base", "mods"],
        additionalProperties: false,
      },
    },
  },
  required: ["answer", "steps"],
  additionalProperties: false,
} as const;
