// Compares WebAssembly engine outputs against the native LuaJIT reference.
// Exit code 1 if any build differs beyond the tolerance.
// Usage: node tools/ref/compare.mjs [--tolerance 1e-9] [--verbose]
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { goldenDir } from "../pipeline/paths.mjs";
import { compareOutputs } from "../../packages/engine/src/parity.ts";

const args = process.argv.slice(2);
const tolIndex = args.indexOf("--tolerance");
const tolerance = tolIndex >= 0 ? Number(args[tolIndex + 1]) : 1e-9;
const verbose = args.includes("--verbose");

const nativeDir = join(goldenDir, "out", "native");
const wasmDir = join(goldenDir, "out", "wasm");
const names = readdirSync(nativeDir).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort();
const report = [];
let failed = 0;

for (const file of names) {
  const name = file.replace(/\.json$/, "");
  const wasmPath = join(wasmDir, file);
  if (!existsSync(wasmPath)) {
    const errPath = join(wasmDir, `${name}.error.txt`);
    const detail = existsSync(errPath) ? readFileSync(errPath, "utf8").split("\n")[0] : "no output";
    console.log(`MISSING ${name}: ${detail}`);
    report.push({ name, status: "MISSING", detail });
    failed++;
    continue;
  }
  const result = compareOutputs(JSON.parse(readFileSync(join(nativeDir, file), "utf8")), JSON.parse(readFileSync(wasmPath, "utf8")), tolerance);
  const status = result.diffs.length ? "DIFF" : "OK";
  if (result.diffs.length) failed++;
  report.push({ name, status, ...result });
  console.log(`${status.padEnd(4)} ${name.padEnd(52)} ${String(result.exact).padStart(4)}/${result.total} exact, ${result.close} within ${tolerance}, ${result.diffs.length} differ`);
  for (const d of result.diffs.slice(0, verbose ? 50 : 5)) {
    console.log(`       ${d.key}: native=${JSON.stringify(d.expected)} wasm=${JSON.stringify(d.actual)}${Number.isFinite(d.rel) ? ` (rel ${d.rel.toExponential(2)})` : ""}`);
  }
}

console.log(`\n${report.length - failed}/${report.length} builds match the native reference (tolerance ${tolerance}).`);
writeFileSync(join(goldenDir, "out", "parity-report.json"), JSON.stringify({ tolerance, builds: report }, null, 2));
process.exit(failed ? 1 : 0);
