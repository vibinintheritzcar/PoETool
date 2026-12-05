// Runs every corpus build through the WebAssembly engine in Node and writes outputs to
// tests/golden/out/wasm, mirroring tools/ref/run-native.mjs.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { engineDir, goldenDir } from "../pipeline/paths.mjs";
import { readPobFiles } from "../pipeline/pob-files.mjs";
import { PobEngine } from "../../packages/engine/src/runtime.ts";

const outDir = join(goldenDir, "out", "wasm");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const { default: createPobLua } = await import(pathToFileURL(join(engineDir, "wasm", "pob-lua.mjs")).href);
const hostLua = readFileSync(join(engineDir, "lua", "host.lua"), "utf8");
const quiet = (text) => {
  if (!/^(missing node|Load|Process|Uniq|Rares|Startup|Unicode|Image ')/.test(text)) console.log(text);
};

const t0 = performance.now();
const files = readPobFiles();
const engine = await PobEngine.boot(createPobLua, files, hostLua, { print: quiet, printErr: quiet });
const bootMs = performance.now() - t0;
writeFileSync(join(outDir, "_info.json"), engine.call("info"));

const builds = readdirSync(join(goldenDir, "builds")).filter((f) => f.endsWith(".xml")).sort();
const timings = [];
for (const file of builds) {
  const name = file.replace(/\.xml$/, "");
  const xml = readFileSync(join(goldenDir, "builds", file), "utf8");
  const t1 = performance.now();
  let ok = true;
  try {
    engine.call("load_xml", xml);
  } catch (err) {
    ok = false;
    writeFileSync(join(outDir, `${name}.error.txt`), String(err.message));
  }
  const loadMs = performance.now() - t1;
  if (ok) writeFileSync(join(outDir, `${name}.json`), engine.call("output"));
  timings.push({ name, loadMs, ok });
  console.log(`${name.padEnd(52)} ${loadMs.toFixed(1).padStart(8)} ms ${ok ? "" : "ERROR (see .error.txt)"}`);
}

const info = JSON.parse(engine.call("info"));
writeFileSync(join(outDir, "_timings.json"), JSON.stringify({ runtime: info.runtime, bootMs, files: files.length, luaHeapKb: engine.memoryKb(), builds: timings }, null, 2));
console.log(`boot ${bootMs.toFixed(1)} ms (${info.runtime}, ${files.length} files), Lua heap ${(engine.memoryKb() / 1024).toFixed(0)} MB`);
