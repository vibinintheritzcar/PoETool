// The chat loop: send the conversation, run any tools the model asks for, repeat until it answers.
import { loadLeagues } from "../data/prices.ts";
import { complete, type Message } from "./openrouter.ts";
import { characterLine, runTool, setLastUserText, TOOL_SPECS, type Card } from "./tools.ts";

const MAX_ROUNDS = 8;

/** The name the chat answers as. */
export const HELPER_NAME = "Exile Companion Helper";

// Patch and data dates, baked in at build time (vite.config.ts). Missing under node tests.
declare const __DATA__: { patch: string; gameData: string; wiki: string; wikiPatch?: string } | undefined;

/**
 * The helper's instructions. With `tools: false` (one-shot JSON answers such as the Loot verdict or a
 * plan) it drops the "call a tool first" rule: with no tools to call, models otherwise reply "I'll check
 * first" with no JSON, or nothing at all.
 */
const TOOLS_RULE =
  "What you remember about PoE2 from training is out of date: skills, items and numbers change every patch, and it often mixes in PoE1. Treat it as unreliable. For any fact about a skill, support, item, unique, mechanic, number, quest, ascendancy or price, call a tool first and answer from what it returns: search_wiki/read_wiki for mechanics and quests, lookup_gem and lookup_item for game data, lookup_ascendancy for ascendancies, lookup_passive for passive tree nodes (keystones, notables) and whether the current patch still has them, price_check for prices, guide_step for their build or what to do next, passive_tree for their planned passive trees on the Tree tab. If the tools don't have it, say you couldn't confirm it for the current patch rather than guessing, and never invent numbers.";

const GUIDE_RULE =
  "Build advice: when asked for a build, call find_build, recommend exactly one guide that fits what they asked for (for \"simple\", the lowest complexity; prefer the current patch) and say why in a few bullets, then call load_guide so it's on their Build tab. Mention another only if they ask for options. When they share a build or a guide link, call follow_guide. Never say you saved, loaded or opened something unless a tool did it.";

/**
 * Cards for the gems and items the answer talks about. Lookups the model made along the way (a
 * skill it compared and dropped) would otherwise show as cards the answer never mentions.
 */
export function relevantCards(text: string, cards: Card[]): Card[] {
  const said = text.toLowerCase();
  const seen = new Set<string>();
  return cards.filter((c) => {
    const key = JSON.stringify(c);
    if (seen.has(key)) return false;
    seen.add(key);
    return c.kind === "gem" || c.kind === "base" || c.kind === "unique" ? said.includes(c.name.toLowerCase()) : true;
  });
}

const NO_TOOLS_RULE =
  "What you remember about PoE2 from training is out of date and often mixes in PoE1, so lean on what this request gives you: the item text, prices and character. There are no tools in this request: don't say you will look something up, just answer. If you are unsure of a fact, say so briefly rather than inventing numbers.";

/**
 * One-shot JSON answer with no tools: asks once, and once more if the reply doesn't parse (free models
 * sometimes chatter or return nothing). Throws `failure` if neither reply parses.
 */
export async function askJson<T>(
  prompt: string,
  parse: (reply: string) => T | undefined,
  failure: string,
  signal?: AbortSignal,
): Promise<{ value: T; cost: number }> {
  const messages: Message[] = [
    { role: "system", content: await systemPrompt({ tools: false }) },
    { role: "user", content: prompt },
  ];
  let cost = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { message, cost: c } = await complete(
      attempt === 0 ? messages : [...messages, { role: "user", content: "Reply with only the JSON object, nothing else." }],
      { json: true, signal },
    );
    cost += c ?? 0;
    const value = parse(message.content ?? "");
    if (value !== undefined) return { value, cost };
  }
  throw new Error(failure);
}

export async function systemPrompt({ tools = true }: { tools?: boolean } = {}): Promise<string> {
  const leagues = await loadLeagues().catch(() => undefined);
  const league = leagues?.current
    ? `The current league is ${leagues.current}.`
    : `No challenge league is running right now${leagues?.last ? ` (the last was ${leagues.last})` : ""}; players are in Standard.`;
  const data = typeof __DATA__ === "object" ? __DATA__ : undefined;
  const today = new Date().toISOString().slice(0, 10);
  return [
    `You are ${HELPER_NAME}, the assistant built into Exile Companion, a Path of Exile 2 site for a friendly guild. If asked who you are, say that name; don't name the AI model or company behind you.`,
    "This is Path of Exile 2, not Path of Exile 1: classes, skills, items, currency and mechanics differ. Never answer from PoE1 knowledge.",
    `Today is ${today}.${data?.patch ? ` The game data here is for patch ${data.patch}` : ""}${data?.gameData ? ` (game data from ${data.gameData}` : ""}${data?.wiki ? `, wiki copy from ${data.wiki})` : data?.gameData ? ")" : ""}.`,
    tools ? TOOLS_RULE : NO_TOOLS_RULE,
    tools ? wikiRule(data) : "",
    "Stay on Path of Exile 2, this player's character and this site. If asked about something else, say in one line that you only help with PoE2.",
    tools ? "When you learn something about the player's character, save it with update_character." : "",
    tools ? GUIDE_RULE : "",
    "Be brief and practical: lead with the answer or the next step, then a few short bullet points. Plain words, no hype. Prices in exalted or divine orbs.",
    "Rare items have no market price; judge them by their mods for this character and say what similar items roughly go for only if you know.",
    league,
    `The player's character: ${characterLine()}`,
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** What the wiki copy covers: its pages can lag the game data, but it holds the newest patch notes. */
function wikiRule(data: { patch?: string; wikiPatch?: string } | undefined): string {
  const notes = data?.wikiPatch ? `Version ${data.wikiPatch}` : "";
  return [
    "The wiki copy can lag behind the game: many pages may still describe an older patch. lookup_passive, lookup_ascendancy, lookup_gem and lookup_item come from the current patch's own game data: when the wiki disagrees with them, trust them and say the wiki page may be out of date.",
    notes ? `For what the newest patch changed, read the patch notes: read_wiki "${notes}" with find set to the topic (e.g. find "Point Blank").` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The instruction for the last answer once lookups are used up. A system message, so models don't reply to it. */
export const FINAL_ANSWER =
  "Lookups are finished. Write your final answer to the player now from what the lookups returned. Don't mention lookups, tools, rounds or this instruction; if something couldn't be confirmed, say so plainly.";

/** Drops an opening line where the model talks about its lookups instead of answering ("I'll answer now with…"). */
export function stripMeta(text: string): string {
  const t = text.trim();
  const first = t.split("\n", 1)[0];
  const meta = /^(ok(ay)?|alright|sure|got it)?[,.!\s]*(i'?ll|i will|i'?m going to|let me)\b.*\b(answer|respond|lookups?|look-?ups?|tools?|searches|what (i|the tools?) (found|returned))\b/i;
  if (first.length < 160 && meta.test(first)) {
    const rest = t.slice(first.length).trim();
    if (rest) return rest;
  }
  return t;
}

export interface Turn {
  text: string;
  cards: Card[];
  cost: number;
}

/** Runs one player message to the final answer. `history` holds earlier user/assistant text. */
export async function ask(history: Message[], user: Message, onStep?: (what: string) => void, signal?: AbortSignal): Promise<Turn> {
  const messages: Message[] = [{ role: "system", content: await systemPrompt() }, ...history, user];
  const said = user.content;
  setLastUserText(typeof said === "string" ? said : Array.isArray(said) ? said.map((p) => ("text" in p ? p.text : "")).join("\n") : "");
  const cards: Card[] = [];
  let cost = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { message, cost: c } = await complete(messages, { tools: TOOL_SPECS, signal });
    cost += c ?? 0;
    messages.push(message);
    if (!message.tool_calls?.length) return { text: stripMeta(message.content ?? "") || "(no answer)", cards, cost };
    for (const call of message.tool_calls) {
      onStep?.(STEP_LABEL[call.function.name] ?? "Looking things up");
      const result = await runTool(call.function.name, call.function.arguments);
      if (result.cards) cards.push(...result.cards);
      messages.push({ role: "tool", tool_call_id: call.id, content: result.text });
    }
  }
  // Out of rounds: ask for an answer with what it has.
  const { message, cost: c } = await complete([...messages, { role: "system", content: FINAL_ANSWER }], { signal });
  return { text: stripMeta(message.content ?? "") || "(no answer)", cards, cost: cost + (c ?? 0) };
}

const STEP_LABEL: Record<string, string> = {
  update_character: "Saving your character",
  price_check: "Checking prices",
  search_wiki: "Searching the wiki",
  read_wiki: "Reading the wiki",
  lookup_gem: "Looking up the gem",
  lookup_item: "Looking up the item",
  guide_step: "Checking your guide",
  follow_guide: "Reading the build",
  find_build: "Finding builds on maxroll",
  load_guide: "Loading the guide",
  passive_tree: "Reading your passive tree",
  lookup_passive: "Looking up the passive tree",
  lookup_ascendancy: "Looking up the ascendancy",
  trade_link: "Making a trade link",
};
