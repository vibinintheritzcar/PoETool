// Loot verdict: keep, sell, salvage or equip, for this character, with a short reason.
import { describe, getCharacter } from "../character/store.ts";
import { formatPrice, type PriceAnswer } from "../data/prices.ts";
import { complete } from "./openrouter.ts";
import { systemPrompt } from "./agent.ts";

export type VerdictKind = "equip" | "keep" | "sell" | "salvage" | "vendor";

export interface Verdict {
  verdict: VerdictKind;
  headline: string;
  reasons: string[];
  cost: number;
}

const KINDS: VerdictKind[] = ["equip", "keep", "sell", "salvage", "vendor"];

/** Pulls the first JSON object out of a reply, even with chatter or code fences around it. */
export function parseVerdict(reply: string): Omit<Verdict, "cost"> | undefined {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    const v = JSON.parse(reply.slice(start, end + 1)) as { verdict?: string; headline?: string; reasons?: unknown };
    const verdict = String(v.verdict ?? "").toLowerCase() as VerdictKind;
    if (!KINDS.includes(verdict) || !v.headline) return undefined;
    const reasons = Array.isArray(v.reasons) ? v.reasons.map(String).slice(0, 4) : [];
    return { verdict, headline: String(v.headline), reasons };
  } catch {
    return undefined;
  }
}

export async function judgeItem(itemText: string, price: PriceAnswer | undefined, signal?: AbortSignal): Promise<Verdict> {
  const character = getCharacter();
  const prompt = [
    "Judge this item for my character. Reply with only a JSON object:",
    '{"verdict": "equip" | "keep" | "sell" | "salvage" | "vendor", "headline": "one short sentence", "reasons": ["2-3 short reasons"]}',
    "- equip: better than what this character likely wears now, or clearly useful right away",
    "- keep: worth holding for later, another build, or crafting",
    "- sell: worth trading to other players",
    "- salvage: not worth selling, but salvage it for its quality or sockets",
    "- vendor: worthless, sell to a vendor",
    describe(character) === "Not known yet." ? "I haven't said what character I play, so judge it generally." : "",
    price ? `Market price: ${formatPrice(price)} on poe.ninja (${price.league}${price.lastLeague ? ", last league" : ""}${price.thin ? ", few listings" : ""}).` : "There's no market price for this item.",
    "",
    "The item, as copied from the game:",
    itemText.slice(0, 4000),
  ].join("\n");
  const { message, cost } = await complete(
    [
      { role: "system", content: await systemPrompt() },
      { role: "user", content: prompt },
    ],
    { json: true, signal },
  );
  const parsed = parseVerdict(message.content ?? "");
  if (!parsed) throw new Error("The model's answer wasn't a verdict. Try again, or pick another model.");
  return { ...parsed, cost: cost ?? 0 };
}
