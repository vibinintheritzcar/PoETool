// Packs everything the web app needs to run the engine into apps/web/public:
//   engine/pob2.bundle.bin   PoB2 Lua sources + runtime libs (see packages/engine/src/bundle.ts)
//   engine/pob-lua.{mjs,wasm}, engine/host.lua
//   corpus/                 golden builds + native reference outputs, for the in-browser parity check
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { repoRoot, engineDir, goldenDir, pobRoot } from "./paths.mjs";
import { readPobFiles } from "./pob-files.mjs";

const publicDir = join(repoRoot, "apps", "web", "public");
const engineOut = join(publicDir, "engine");
const corpusOut = join(publicDir, "corpus");
mkdirSync(engineOut, { recursive: true });
mkdirSync(corpusOut, { recursive: true });

const pobVersion = readFileSync(join(repoRoot, "pob2.version"), "utf8").trim();

// Engine bundle
const files = readPobFiles();
let offset = 0;
const entries = files.map((f) => {
  const entry = { path: f.path, offset, size: f.data.length };
  offset += f.data.length;
  return entry;
});
const header = Buffer.from(JSON.stringify({ pobVersion, files: entries }));
const lengthPrefix = Buffer.alloc(4);
lengthPrefix.writeUInt32LE(header.length, 0);
const raw = Buffer.concat([lengthPrefix, header, ...files.map((f) => f.data)]);
const gz = gzipSync(raw, { level: 9 });
writeFileSync(join(engineOut, "pob2.bundle.bin"), gz);
console.log(`engine bundle: ${files.length} files, ${(raw.length / 1e6).toFixed(1)} MB raw, ${(gz.length / 1e6).toFixed(1)} MB gzip`);

// Runtime + host
const wasmDir = join(engineDir, "wasm");
if (!existsSync(join(wasmDir, "pob-lua.wasm"))) throw new Error("Run `pnpm engine:wasm` first");
for (const f of ["pob-lua.mjs", "pob-lua.wasm"]) copyFileSync(join(wasmDir, f), join(engineOut, f));
copyFileSync(join(engineDir, "lua", "host.lua"), join(engineOut, "host.lua"));

// Corpus + reference outputs
const nativeDir = join(goldenDir, "out", "native");
const builds = readdirSync(join(goldenDir, "builds")).filter((f) => f.endsWith(".xml")).sort();
const index = [];
for (const file of builds) {
  const name = file.replace(/\.xml$/, "");
  copyFileSync(join(goldenDir, "builds", file), join(corpusOut, file));
  const expected = join(nativeDir, `${name}.json`);
  if (existsSync(expected)) copyFileSync(expected, join(corpusOut, `${name}.expected.json`));
  index.push({ name, hasExpected: existsSync(expected) });
}
const nativeTimings = existsSync(join(nativeDir, "_timings.json")) ? JSON.parse(readFileSync(join(nativeDir, "_timings.json"), "utf8")) : null;
writeFileSync(join(corpusOut, "index.json"), JSON.stringify({ pobVersion, reference: nativeTimings?.runtime ?? null, builds: index }, null, 2));
console.log(`corpus: ${index.length} builds (${index.filter((b) => b.hasExpected).length} with reference outputs)`);
console.log(`PoB2 ${pobVersion} from ${pobRoot}`);
