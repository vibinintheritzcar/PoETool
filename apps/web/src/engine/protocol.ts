// Messages between the UI thread and the engine worker.

export interface BuildSummary {
  className: string;
  ascendancy: string;
  level: number;
  mainSkill?: string;
  treeVersion?: string;
  stats: Record<string, number | undefined>;
}

export interface BootInfo {
  downloadMs: number;
  bootMs: number;
  files: number;
  heapMb: number;
  runtime: string;
  pobVersion: string;
  treeVersion: string;
}

/** Equipped gear and skill gems, as PoB2 holds them. */
export interface BuildDetails {
  gear: { slot: string; name: string; base: string; rarity: string; mods: string[] }[];
  /** `group` is the skill's socket group in PoB, for its gems' tooltips. */
  skills: { group?: number; skill: string; supports: string[]; main: boolean; enabled: boolean }[];
}

/**
 * What the build has that this PoB version doesn't know (newer game content). PoB leaves these
 * out of the numbers without an error: equipped items, gems, and the count of passives.
 */
export interface NewerContent {
  items: { slot: string; name: string }[];
  gems: string[];
  passives: number;
}

export interface LoadResult {
  ms: number;
  summary: BuildSummary;
  nodes: number[];
  /** Missing when the engine couldn't read them; stats still load. */
  details?: BuildDetails;
  /** Missing when the check couldn't run. */
  newer?: NewerContent;
}

/** Real options for AI suggestions, from PoB's data for the loaded build. */
export interface AdviceContext {
  notables: { id: number; name: string; cost: number; ascendancy?: string; stats: string[] }[];
  keystones: { id: number; name: string; cost: number; ascendancy?: string; stats: string[] }[];
  taken: { name: string; kind: string; stats: string[] }[];
  supports: string[];
  pointsUsed: number;
  mainSkill?: string;
}

export type WhatIfChange =
  | { kind: "gem"; skill?: string; add?: string; remove?: string }
  | { kind: "passive"; node: string | number }
  | { kind: "gear"; slot: string; base?: string; mods: string[] };

/** One change measured by PoB's calculator; stats use the summary's keys. */
export interface WhatIfResult {
  before: Record<string, number | undefined>;
  after: Record<string, number | undefined>;
  // gem
  skill?: string;
  added?: string;
  removed?: string;
  // passive
  node?: number;
  name?: string;
  cost?: number;
  path?: number[];
  // gear
  slot?: string;
  base?: string;
  replaces?: string;
  unknown?: string[];
}

/** Which hover tooltip to build: a passive, the item in a PoB slot, or a gem in a socket group. */
export type TooltipRequest = { kind: "node"; id: number } | { kind: "item"; slot: string } | { kind: "gem"; group: number; name: string };

/** One line of a PoB tooltip: text with PoB's colour codes (^7, ^xRRGGBB), or a separator. */
export interface TooltipLine {
  size?: number;
  text?: string;
  italic?: boolean;
  separator?: boolean;
}

/** PoB's own hover tooltip, as desktop PoB shows it, stat differences included. */
export interface PobTooltip {
  lines: TooltipLine[];
  /** Item rarity (NORMAL, MAGIC, RARE, UNIQUE, RELIC) or GEM. */
  header?: string;
  /** A skill the passive grants, shown beside it in PoB. */
  skill?: TooltipLine[];
}

export interface ParityRow {
  name: string;
  ms: number;
  total: number;
  exact: number;
  diffs: number;
  firstDiff?: string;
  error?: string;
}

export interface EngineMethods {
  boot(): Promise<BootInfo>;
  loadCode(code: string): Promise<LoadResult>;
  loadCorpus(name: string): Promise<LoadResult>;
  corpusNames(): Promise<string[]>;
  parity(): Promise<ParityRow[]>;
  /** Loads the build from its code if it isn't the one loaded, then lists its options. */
  adviceContext(code: string): Promise<AdviceContext>;
  /** Loads the build from its code if needed, then measures one change. */
  whatIf(code: string, change: WhatIfChange): Promise<WhatIfResult>;
  /** Loads the build from its code if needed, then builds PoB's hover tooltip for one thing. */
  tooltip(code: string, request: TooltipRequest): Promise<PobTooltip>;
}

export type Request = { id: number; method: keyof EngineMethods; args: unknown[] };
export type Response = { id: number; result: unknown } | { id: number; error: string } | { progress: ParityRow; done: number; of: number };
