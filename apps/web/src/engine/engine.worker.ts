/// <reference lib="webworker" />
// Runs PoB2 (Lua 5.2 in WebAssembly) off the UI thread.
import { PobEngine, fetchBundle, compareOutputs, type CreatePobLua } from "@poetool/engine";
import type {
  AdviceContext,
  ApplyResult,
  BootInfo,
  EngineMethods,
  LoadResult,
  ParityRow,
  PobTooltip,
  RankResult,
  Request,
  Response,
  WhatIfResult,
} from "./protocol.ts";

declare const self: DedicatedWorkerGlobalScope;

const base = new URL(import.meta.env.BASE_URL, self.location.origin).href;
let engine: PobEngine | undefined;
/** The code of the build the engine holds, so advice calls reload only when another build was opened since. */
let loadedCode: string | null = null;

function post(message: Response) {
  self.postMessage(message);
}

function requireEngine(): PobEngine {
  if (!engine) throw new Error("Engine not booted");
  return engine;
}

function loadResult(start: number): LoadResult {
  const e = requireEngine();
  let details: LoadResult["details"];
  try {
    details = JSON.parse(e.call("details"));
  } catch (err) {
    // Gear and gems are extras: a build whose items PoB can't list still loads with its stats.
    console.warn("POETool: couldn't read gear and gems", err);
  }
  let newer: LoadResult["newer"];
  try {
    newer = JSON.parse(e.call("missing"));
  } catch (err) {
    console.warn("POETool: couldn't check for content newer than PoB", err);
  }
  let stages: LoadResult["stages"];
  try {
    const s = JSON.parse(e.call("stages")) as NonNullable<LoadResult["stages"]>;
    if (s.specs.length > 1) stages = s;
  } catch (err) {
    console.warn("POETool: couldn't list the build's stages", err);
  }
  let checkup: LoadResult["checkup"];
  try {
    checkup = JSON.parse(e.call("checkup"));
  } catch (err) {
    console.warn("POETool: couldn't run the character check-up", err);
  }
  return {
    ms: performance.now() - start,
    summary: JSON.parse(e.call("summary")),
    nodes: JSON.parse(e.call("allocated_nodes")),
    details,
    newer,
    checkup,
    stages,
  };
}

function ensureLoaded(code: string) {
  if (loadedCode === code) return;
  loadedCode = null;
  requireEngine().call("load_code", code);
  loadedCode = code;
}

async function fetchText(path: string): Promise<string> {
  const res = await fetch(base + path);
  if (!res.ok) throw new Error(`Failed to fetch ${path} (${res.status})`);
  return res.text();
}

const methods: EngineMethods = {
  async boot(): Promise<BootInfo> {
    const t0 = performance.now();
    const [module, bundle, hostLua] = await Promise.all([
      import(/* @vite-ignore */ `${base}engine/pob-lua.mjs`) as Promise<{ default: CreatePobLua }>,
      fetchBundle(`${base}engine/pob2.bundle.bin`),
      fetchText("engine/host.lua"),
    ]);
    const t1 = performance.now();
    engine = await PobEngine.boot(module.default, bundle.files, hostLua, {
      locateFile: (file) => `${base}engine/${file}`,
      print: () => {},
      printErr: (text) => console.warn("[engine]", text),
    });
    const bootMs = performance.now() - t1;
    const info = JSON.parse(engine.call("info"));
    const heapKb = Number(engine.call("gc"));
    return { downloadMs: t1 - t0, bootMs, files: bundle.files.length, heapMb: heapKb / 1024, ...info };
  },

  async loadCode(code) {
    const t = performance.now();
    loadedCode = null;
    requireEngine().call("load_code", code);
    loadedCode = code;
    return loadResult(t);
  },

  async loadCorpus(name) {
    const xml = await fetchText(`corpus/${name}.xml`);
    const t = performance.now();
    loadedCode = null;
    requireEngine().call("load_xml", xml);
    return loadResult(t);
  },

  async adviceContext(code) {
    ensureLoaded(code);
    return JSON.parse(requireEngine().call("advice_context")) as AdviceContext;
  },

  async whatIf(code, change) {
    ensureLoaded(code);
    try {
      return JSON.parse(requireEngine().call("whatif", JSON.stringify(change))) as WhatIfResult;
    } catch (err) {
      // host.lua raises plain sentences; drop Lua's location prefix and traceback.
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(msg.replace(/\nstack traceback:[\s\S]*$/, "").replace(/^[^\n]*?\.lua:\d+: /, ""));
    }
  },

  async chooseStage(code, choice) {
    ensureLoaded(code);
    return requireEngine().call("choose_stage", JSON.stringify(choice));
  },

  async plannerBuild(code, request) {
    ensureLoaded(code);
    return requireEngine().call("planner_build", JSON.stringify(request));
  },

  async apply(code, changes) {
    ensureLoaded(code);
    try {
      return JSON.parse(requireEngine().call("apply", JSON.stringify({ changes }))) as ApplyResult;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(msg.replace(/\nstack traceback:[\s\S]*$/, "").replace(/^[^\n]*?\.lua:\d+: /, ""));
    }
  },

  async rank(code, request) {
    ensureLoaded(code);
    return JSON.parse(requireEngine().call("rank", JSON.stringify(request))) as RankResult;
  },

  async tooltip(code, request) {
    ensureLoaded(code);
    return JSON.parse(requireEngine().call("tooltip", JSON.stringify(request))) as PobTooltip;
  },

  async corpusNames() {
    const index = JSON.parse(await fetchText("corpus/index.json")) as { builds: { name: string }[] };
    return index.builds.map((b) => b.name);
  },

  async parity() {
    const e = requireEngine();
    const names = await methods.corpusNames();
    const rows: ParityRow[] = [];
    for (const name of names) {
      const [xml, expectedText] = await Promise.all([fetchText(`corpus/${name}.xml`), fetchText(`corpus/${name}.expected.json`)]);
      const t = performance.now();
      let row: ParityRow;
      try {
        loadedCode = null;
        e.call("load_xml", xml);
        const ms = performance.now() - t;
        const result = compareOutputs(JSON.parse(expectedText), JSON.parse(e.call("output")));
        const d = result.diffs[0];
        row = {
          name,
          ms,
          total: result.total,
          exact: result.exact + result.close,
          diffs: result.diffs.length,
          firstDiff: d && `${d.key}: ${String(d.expected)} vs ${String(d.actual)}`,
        };
      } catch (err) {
        row = { name, ms: performance.now() - t, total: 0, exact: 0, diffs: 0, error: err instanceof Error ? err.message : String(err) };
      }
      rows.push(row);
      post({ progress: row, done: rows.length, of: names.length });
    }
    return rows;
  },
};

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, method, args } = event.data;
  try {
    const fn = methods[method] as (...a: unknown[]) => Promise<unknown>;
    post({ id, result: await fn(...args) });
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
