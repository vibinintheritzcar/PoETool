// Messages between the UI thread and the engine worker.

export interface BuildSummary {
  className: string;
  ascendancy: string;
  level: number;
  mainSkill?: string;
  treeVersion?: string;
  context?: { preset?: string; config: string; passiveTree: string; overrides: Record<string, string | number | boolean> };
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
  /** `raw` is PoB's own text for the item, so another build's ranking can try it. */
  gear: { slot: string; name: string; base: string; rarity: string; mods: string[]; raw?: string }[];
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
  /** The character check-up. Missing when it couldn't run. */
  checkup?: Check[];
  /** A guide's stages (PoB loadouts or passive trees), when it has more than one. */
  stages?: Stages;
}

export interface Stages {
  loadouts: string[];
  specs: { id: number; title: string; nodes: number }[];
  activeSpec: number;
  activeTitle: string;
}

/** A stage to make active: a PoB loadout by name, or a passive tree by its position. */
export type StageChoice = { loadout: string } | { spec: number };

/** One check-up finding, from PoB's own conditions (host.lua `checkup`). The app words it. */
export type Check =
  | { kind: "attribute"; attribute: string; need: number; have: number; from?: string }
  | { kind: "reserved"; pool: string; over: number }
  | { kind: "cost"; pool: string; skills: string[] }
  | { kind: "movement"; speed: number }
  | { kind: "gem"; skill: string; gemLevel: number; usable: number; main: boolean };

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
  | { kind: "gear"; slot: string; base?: string; mods: string[] }
  /** An item as the game copies it (Ctrl+C), measured in every slot it fits. */
  | { kind: "item"; raw: string }
  /** A waystone as the game copies it, each mod measured against the build. */
  | { kind: "map"; raw: string }
  /** The crafting helper: an equipped piece (slot) or a pasted one (raw), and the mods it could gain. */
  | { kind: "craft"; slot?: string; raw?: string };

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
  // item (the item checker): the result in each slot it fits
  slots?: { slot: string; after: Record<string, number | undefined>; replaces?: string }[];
  item?: {
    name?: string;
    base?: string;
    rarity?: string;
    type?: string;
    corrupted?: boolean;
    unidentified?: boolean;
    itemLevel?: number;
    /** The crafting helper: the slot an equipped piece came from. */
    fromSlot?: string;
  };
  // map (the map check): each mod, and all measured mods together
  mods?: MapModResult[];
  together?: Record<string, number | undefined>;
  map?: { name?: string; tier?: number; unidentified?: boolean; corrupted?: boolean };
  // craft (the crafting helper): after = the item as it is; each option's after = with that mod added
  fits?: string[];
  craft?: { prefixes: CraftSide; suffixes: CraftSide };
}

export interface CraftSide {
  used: number;
  limit: number;
  options: CraftOption[];
}

/** One modifier an item could gain: its best tier within the item level, at a middle roll. */
export interface CraftOption {
  group: string;
  lines: string[];
  ranges: string[];
  level: number;
  affix?: string;
  /** Tiers of this group above the item level. */
  higher?: number;
  after: Record<string, number | undefined>;
}

/** One waystone mod: measured by PoB, slower kills (more monster life), a note PoB can't measure, loot, or unknown. */
export interface MapModResult {
  line: string;
  kind: "measured" | "slower" | "note" | "reward" | "unknown";
  after?: Record<string, number | undefined>;
  note?: string;
  amount?: number;
  element?: string;
  curse?: string;
}

/**
 * One kind of candidate change for the ranked next steps, all measured by PoB on the build:
 * every support that fits the main skill, nearby notables and keystones (and the target's own
 * passives), the target's items slot by slot, and a resistance added to an equipped piece.
 */
export type RankRequest =
  | { kind: "gems"; from?: number; count?: number }
  | { kind: "passives"; maxCost?: number; target?: number[] }
  | { kind: "gear"; gear: { slot: string; raw: string }[] }
  | { kind: "fixes"; fixes: { element: string; amount: number }[] };

/** One measured candidate; which fields are set depends on the request's kind. */
export interface RankOption {
  after: Record<string, number | undefined>;
  name?: string;
  // gems: the support's family (Fire Penetration I and II share one)
  family?: string;
  // passives
  id?: number;
  keystone?: boolean;
  ascendancy?: boolean;
  /** The target build has this passive. */
  target?: boolean;
  cost?: number;
  path?: number[];
  stats?: string[];
  // gear and fixes: PoB's slot name, and what is there now
  slot?: string;
  base?: string;
  rarity?: string;
  replaces?: string;
  requiresLevel?: number;
  // fixes
  element?: string;
  amount?: number;
  line?: string;
}

export interface RankResult {
  before: Record<string, number | undefined>;
  options: RankOption[];
  // gems
  skill?: string;
  /** The support each option replaces, when the main skill's supports are full. */
  replaces?: string;
  supports?: number;
  /** gems: how many candidates there are in all, when measured in chunks. */
  total?: number;
}

/** One change `apply` can make to the build, as PoB's own tabs would. */
export type ApplyChange =
  | { kind: "passive"; id: number }
  | { kind: "gem"; skill?: string; add: string; remove?: string }
  | { kind: "item"; slot: string; raw: string }
  | { kind: "fix"; slot: string; line: string };

/** Several changes applied together: PoB's numbers, the changed build's PoB code, and what didn't fit. */
export interface ApplyResult {
  before: Record<string, number | undefined>;
  after: Record<string, number | undefined>;
  code: string;
  /** 1-based positions in the request, with PoB's reason. */
  skipped: { index: number; reason: string }[];
}

/** Which hover tooltip to build: a passive, the item in a PoB slot, or a gem in a socket group. */
export type TooltipRequest =
  | { kind: "node"; id: number }
  | { kind: "item"; slot: string }
  | { kind: "gem"; group: number; name: string }
  /** The item a gear step would leave in its slot, compared with what's equipped. */
  | { kind: "change"; change: { kind: "item"; slot: string; raw: string } | { kind: "fix"; slot: string; line: string } };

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
  /** For an item: its name (a unique's name), base type and rarity, to find its picture. */
  item?: { name: string; base?: string; rarity?: string };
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
  /** Loads the build from its code if needed, then measures one kind of candidate change. */
  rank(code: string, request: RankRequest): Promise<RankResult>;
  /** The build with another stage active, as a PoB code (D29). */
  chooseStage(code: string, choice: StageChoice): Promise<string>;
  /** The build as a Build object for the game's Build Planner (*.build JSON, D28). */
  plannerBuild(code: string, request: { name?: string; description?: string }): Promise<string>;
  /** Applies changes together on the loaded build, then puts it back as it was. */
  apply(code: string, changes: ApplyChange[]): Promise<ApplyResult>;
  /** Loads the build from its code if needed, then builds PoB's hover tooltip for one thing. */
  tooltip(code: string, request: TooltipRequest): Promise<PobTooltip>;
}

export type Request = { id: number; method: keyof EngineMethods; args: unknown[] };
export type Response = { id: number; result: unknown } | { id: number; error: string } | { progress: ParityRow; done: number; of: number };
