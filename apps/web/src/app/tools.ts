// Every tool, grouped by activity (D44). The header, the phone menu and the home page all read this
// list, so a new tool is added here once. Only working tools are listed; a group with none is hidden.
import { ClipboardList, Hammer, Map as MapIcon, ScanSearch, UserRound, type LucideIcon } from "lucide-react";
import type { RoutePath } from "./router.ts";

export interface Tool {
  path: RoutePath;
  label: string;
  /** One sentence for the home page. */
  description: string;
  icon: LucideIcon;
  /** Uses the current character, so it needs one open. */
  needsBuild: boolean;
  /** Other routes that belong to this tool (its tabs), for marking it current. */
  also?: RoutePath[];
}

export interface ToolGroup {
  id: "build" | "items" | "maps" | "levelling";
  label: string;
  tools: Tool[];
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: "build",
    label: "Build",
    tools: [
      {
        path: "character",
        label: "Character",
        description: "Your stats, passive tree, gear and skills, as Path of Building calculates them.",
        icon: UserRound,
        needsBuild: true,
        also: ["tree", "gear", "skills"],
      },
      {
        path: "plan",
        label: "Planner",
        description: "Upgrades ranked by what they do for you, each measured by Path of Building.",
        icon: ClipboardList,
        needsBuild: true,
        also: ["target"],
      },
    ],
  },
  {
    id: "items",
    label: "Items",
    tools: [
      {
        path: "items",
        label: "Item checker",
        description: "Paste an item from the game and see what it would do in each slot it fits.",
        icon: ScanSearch,
        needsBuild: true,
      },
      {
        path: "craft",
        label: "Crafting helper",
        description: "See which modifiers an item could still gain, and which are worth aiming for on your character.",
        icon: Hammer,
        needsBuild: true,
      },
    ],
  },
  {
    id: "maps",
    label: "Maps & farming",
    tools: [
      {
        path: "maps",
        label: "Map check",
        description: "Paste a waystone and see what each of its mods does to your character before you run it.",
        icon: MapIcon,
        needsBuild: true,
      },
    ],
  },
  { id: "levelling", label: "Levelling", tools: [] },
];

/** The groups that have at least one tool. */
export const shownGroups = () => TOOL_GROUPS.filter((g) => g.tools.length > 0);

/** The tool a route belongs to, if any. */
export function toolFor(path: RoutePath): Tool | undefined {
  for (const g of TOOL_GROUPS) for (const t of g.tools) if (t.path === path || t.also?.includes(path)) return t;
  return undefined;
}

export function groupFor(path: RoutePath): ToolGroup | undefined {
  return TOOL_GROUPS.find((g) => g.tools.some((t) => t.path === path || t.also?.includes(path)));
}
