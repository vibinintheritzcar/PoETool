// Messages between the UI thread and the engine worker.

export interface BuildSummary {
  className: string;
  ascendancy: string;
  level: number;
  mainSkill?: string;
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
}

export type Request = { id: number; method: keyof EngineMethods; args: unknown[] };
export type Response =
  | { id: number; result: unknown }
  | { id: number; error: string }
  | { progress: ParityRow; done: number; of: number };
