// The chat loop: send the conversation, run any tools the model asks for, repeat until it answers.
import { loadLeagues } from "../data/prices.ts";
import { complete, type Message } from "./openrouter.ts";
import { characterLine, runTool, TOOL_SPECS, type Card } from "./tools.ts";

const MAX_ROUNDS = 6;

export async function systemPrompt(): Promise<string> {
  const leagues = await loadLeagues().catch(() => undefined);
  const league = leagues?.current
    ? `The current league is ${leagues.current}.`
    : `No challenge league is running right now${leagues?.last ? ` (the last was ${leagues.last})` : ""}; players are in Standard.`;
  return [
    "You are Exile Companion, a helper for Path of Exile 2 players in a friendly guild.",
    "This is Path of Exile 2, not Path of Exile 1: classes, skills, items and mechanics differ. Never answer from PoE1 knowledge.",
    "Look facts up with your tools instead of guessing: search_wiki/read_wiki for mechanics and quests, lookup_gem and lookup_item for game data, price_check for prices, guide_step for questions about their build or what to do next (the guide they follow on the Build tab), passive_tree for their planned passive trees on the Tree tab. If you still aren't sure, say so.",
    "When you learn something about the player's character, save it with update_character.",
    "Be brief and practical: lead with the answer or the next step, then a few short bullet points. Plain words, no hype. Prices in exalted or divine orbs.",
    "Rare items have no market price; judge them by their mods for this character and say what similar items roughly go for only if you know.",
    league,
    `The player's character: ${characterLine()}`,
  ].join("\n");
}

export interface Turn {
  text: string;
  cards: Card[];
  cost: number;
}

/** Runs one player message to the final answer. `history` holds earlier user/assistant text. */
export async function ask(history: Message[], user: Message, onStep?: (what: string) => void, signal?: AbortSignal): Promise<Turn> {
  const messages: Message[] = [{ role: "system", content: await systemPrompt() }, ...history, user];
  const cards: Card[] = [];
  let cost = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { message, cost: c } = await complete(messages, { tools: TOOL_SPECS, signal });
    cost += c ?? 0;
    messages.push(message);
    if (!message.tool_calls?.length) return { text: message.content?.trim() || "(no answer)", cards, cost };
    for (const call of message.tool_calls) {
      onStep?.(STEP_LABEL[call.function.name] ?? "Looking things up");
      const result = await runTool(call.function.name, call.function.arguments);
      if (result.cards) cards.push(...result.cards);
      messages.push({ role: "tool", tool_call_id: call.id, content: result.text });
    }
  }
  // Out of rounds: ask for an answer with what it has.
  const { message, cost: c } = await complete([...messages, { role: "user", content: "Answer now with what you found." }], { signal });
  return { text: message.content?.trim() || "(no answer)", cards, cost: cost + (c ?? 0) };
}

const STEP_LABEL: Record<string, string> = {
  update_character: "Saving your character",
  price_check: "Checking prices",
  search_wiki: "Searching the wiki",
  read_wiki: "Reading the wiki",
  lookup_gem: "Looking up the gem",
  lookup_item: "Looking up the item",
  guide_step: "Checking your guide",
  passive_tree: "Reading your passive tree",
  trade_link: "Making a trade link",
};
