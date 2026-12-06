// View models the UI renders. The engine (or the example scenario) fills them in.
import type { ApplyChange, BuildSummary, Check, NewerContent, Stages } from "../engine/protocol.ts";

export type StatKey = "dps" | "life" | "es" | "mana" | "toughness" | "fire" | "cold" | "lightning" | "chaos";

export type Stats = Partial<Record<StatKey, number>>;
export type Resistance = Extract<StatKey, "fire" | "cold" | "lightning" | "chaos">;
export type ResistanceGaps = Partial<Record<Resistance, number>>;

export interface BreakdownLine {
  label: string;
  value: string;
  negative?: boolean;
  total?: boolean;
}

export type Rarity = "normal" | "magic" | "rare" | "unique";

export interface GearItem {
  slot: string;
  name: string;
  base: string;
  rarity: Rarity;
  mods: string[];
  /** PoB's own text for the item, so the ranking can try a target's item on your character. */
  raw?: string;
}

export interface SkillGroup {
  /** PoB's socket group number, for gem tooltips. */
  group?: number;
  skill: string;
  supports: string[];
  main?: boolean;
  note?: string;
}

export interface BuildView {
  id: string;
  source: "engine";
  /** The bundled example build: a real build calculated like any paste, labelled as an example. */
  example?: boolean;
  /** What the player calls it: character name, or the guide's name. */
  name: string;
  level: number;
  className: string;
  ascendancy?: string;
  mainSkill?: string;
  treeVersion?: string;
  context?: BuildSummary["context"];
  /** Where it came from, in plain words. */
  origin: string;
  stats: Stats;
  resistanceGaps?: ResistanceGaps;
  spirit?: { used: number; total: number };
  allocated?: number[];
  gear?: GearItem[];
  skills?: SkillGroup[];
  breakdowns?: Partial<Record<StatKey, BreakdownLine[]>>;
  /** The PoB code it was loaded from, when there is one. */
  code?: string;
  /** Content newer than this PoB version, which the numbers leave out. Only when there is some. */
  newer?: NewerContent;
  /** The character check-up: mistakes PoB's numbers show that no single upgrade fixes. */
  checkup?: Check[];
  /** A guide's stages, when it has more than one (D29). */
  stages?: Stages;
}

export type StepKind = "gear" | "gem" | "passive";

export interface Part {
  qty: number;
  name: string;
  lines: string[];
  tone: "magic" | "rare" | "gem" | "passive";
  icon: "ring" | "amulet" | "body" | "gem" | "points" | "notable";
}

export interface UpgradeStep {
  id: string;
  kind: StepKind;
  title: string;
  why: string;
  parts: Part[];
  /** Stat deltas measured for this individual change, or scripted for the example. */
  effects: Stats;
  /** PoB snapshots of the imported build before and after this one change. */
  measurement?: { before: Stats; after: Stats; resistanceGaps?: ResistanceGaps };
  /** The headline gain shown on the compact plate. */
  headline: string;
  /** Gear slot or skill this step changes, so other views can flag it. */
  touches?: string;
  /** For passive steps: the notable to reach. */
  passiveTarget?: number;
  /**
   * Where a real step came from: Path of Building's own ranking ("engine"), or AI advice that PoB
   * measured ("ai"). The example plan has none.
   */
  source?: "ai" | "engine";
  /** What Path of Building's measurement covers, in plain words (real steps). */
  checkNote?: string;
  /** The change itself, so several steps can be applied together and exported (`apply`). */
  change?: ApplyChange;
  /** For gear steps: what to search for on the trade site. */
  trade?: { type: string; name?: string };
}

export interface Problem {
  id: string;
  severity: "high" | "medium";
  title: string;
  detail: string;
  fixStep?: string;
}

export interface BuildDiff {
  gear: { summary: string; items: string[] };
  gems: { summary: string; items: string[] };
  passives: { summary: string; items: string[] };
}
