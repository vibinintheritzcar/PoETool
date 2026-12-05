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
if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error("Tolerance must be a finite, nonnegative number.");
const verbose = args.includes("--verbose");

const nativeDir = join(goldenDir, "out", "native");
const wasmDir = join(goldenDir, "out", "wasm");
const names = readdirSync(join(goldenDir, "builds"), { withFileTypes: true })
  .filter((file) => file.isFile() && file.name.endsWith(".xml"))
  .map((file) => file.name.replace(/\.xml$/, ".json"))
  .sort();
if (names.length === 0) throw new Error("The golden corpus has no build fixtures.");
const expected = new Set(names);
const report = [];
let failed = 0;

for (const [runtime, dir] of [["native", nativeDir], ["wasm", wasmDir]]) {
  for (const file of readdirSync(dir)) {
    if (file.endsWith(".json") && !file.startsWith("_") && !expected.has(file)) {
      console.log(`UNEXPECTED ${runtime} output: ${file}`);
      failed++;
    }
  }
}

for (const file of names) {
  const name = file.replace(/\.json$/, "");
  const nativePath = join(nativeDir, file);
  const wasmPath = join(wasmDir, file);
  const missing = [["native", nativePath], ["wasm", wasmPath]].filter(([, path]) => !existsSync(path));
  if (missing.length) {
    const detail = missing.map(([runtime, path]) => {
      const errPath = path.replace(/\.json$/, ".error.txt");
      return `${runtime}: ${existsSync(errPath) ? readFileSync(errPath, "utf8").split("\n")[0] : "no output"}`;
    }).join(", ");
    console.log(`MISSING ${name}: ${detail}`);
    report.push({ name, status: "MISSING", detail });
    failed++;
    continue;
  }
  const result = compareOutputs(JSON.parse(readFileSync(nativePath, "utf8")), JSON.parse(readFileSync(wasmPath, "utf8")), tolerance);
  const status = result.total === 0 ? "EMPTY" : result.diffs.length ? "DIFF" : "OK";
  if (status !== "OK") failed++;
  report.push({ name, status, ...result });
  console.log(`${status.padEnd(4)} ${name.padEnd(52)} ${String(result.exact).padStart(4)}/${result.total} exact, ${result.close} within ${tolerance}, ${result.diffs.length} differ`);
  for (const d of result.diffs.slice(0, verbose ? 50 : 5)) {
    console.log(`       ${d.key}: native=${JSON.stringify(d.expected)} wasm=${JSON.stringify(d.actual)}${Number.isFinite(d.rel) ? ` (rel ${d.rel.toExponential(2)})` : ""}`);
  }
}

const matched = report.filter((build) => build.status === "OK").length;
console.log(`\n${matched}/${report.length} builds match the native reference (tolerance ${tolerance}).`);
writeFileSync(join(goldenDir, "out", "parity-report.json"), JSON.stringify({ tolerance, builds: report }, null, 2));
process.exit(failed ? 1 : 0);
