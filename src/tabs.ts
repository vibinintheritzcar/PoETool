// The three parts of Exile Companion. They ship one at a time (docs/decisions.md, D2 to D4):
// a part moves to "live" only once guildmates use the one before it.

export type TabId = "loot" | "build" | "tree" | "ascendancies" | "tonight";
export type TabStatus = "live" | "next" | "later";

export interface Tab {
  id: TabId;
  /** The address after #/; the id when not set. Plan keeps its old id "tonight" for saved data. */
  path?: string;
  label: string;
  question: string;
  how: string[];
  status: TabStatus;
}

export const TABS: Tab[] = [
  {
    id: "build",
    label: "Build",
    question: "What's my next gem, passive or gear target, and why?",
    how: [
      "Paste the PoB code or pobb.in link from the guide you follow.",
      "Tell it where you are, or paste your own PoB code.",
      "It tracks your steps and explains each one.",
    ],
    status: "live",
  },
  {
    id: "loot",
    label: "Loot",
    question: "Keep it, sell it, salvage it, or is it an upgrade for me?",
    how: [
      "In game, hover an item and press Ctrl+C, then paste it here.",
      "Or drop a screenshot of your stash.",
      "You get a verdict, a price from poe.ninja and a trade search link.",
    ],
    status: "live",
  },
  {
    id: "tree",
    label: "Tree",
    question: "What does the whole passive tree look like, and how do my trees compare?",
    how: [
      "Explore the whole passive tree: search, zoom, and click to take passives.",
      "Keep several named loadouts, or import them from a PoB code or pobb.in link.",
      "Compare two loadouts: what's only in each, and how their stats differ.",
    ],
    status: "live",
  },
  {
    id: "ascendancies",
    label: "Ascendancies",
    question: "Which ascendancies were added or reworked, and what does each tree do?",
    how: [
      "Browse every ascendancy tree in the current patch.",
      "Filter to new and reworked ascendancies with before/after stat diffs.",
      "Click nodes to test an 8-point path.",
    ],
    status: "live",
  },
  {
    id: "tonight",
    path: "plan",
    label: "Plan",
    question: "I have an hour. What should I run, sell and buy?",
    how: [
      "Say how long you have and what you want: currency, levels, a boss.",
      "It plans the session from current prices and your character.",
      "Tick things off as you go.",
    ],
    status: "live",
  },
];

export const STATUS_LABEL: Record<TabStatus, string> = {
  live: "Ready",
  next: "Coming next",
  later: "Coming later",
};

export const tabHash = (tab: Tab) => `#/${tab.path ?? tab.id}`;

/** Where the site opens, and where an unknown address goes (D23: Build first, the owner's call). */
export const DEFAULT_TAB: TabId = "build";

export function tabFromHash(hash: string): TabId {
  const id = hash.replace(/^#\/?/, "").split("/")[0];
  if (id === "plan") return "tonight";
  return TABS.some((tab) => tab.id === id) ? (id as TabId) : DEFAULT_TAB;
}
