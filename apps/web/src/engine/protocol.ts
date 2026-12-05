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
  skills: { skill: string; supports: string[]; main: boolean; enabled: boolean }[];
}

export interface LoadResult {
  ms: number;
  summary: BuildSummary;
  nodes: number[];
  /** Missing when the engine couldn't read them; stats still load. */
  details?: BuildDetails;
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
}

export type Request = { id: number; method: keyof EngineMethods; args: unknown[] };
export type Response =
  | { id: number; result: unknown }
  | { id: number; error: string }
  | { progress: ParityRow; done: number; of: number };
