// Runs every corpus build through PoB2 on native LuaJIT (PoB2's official test image)
// and writes outputs to tests/golden/out/native. These are the reference numbers.
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { goldenDir } from "../pipeline/paths.mjs";
import { dockerRun, IMAGES } from "../pipeline/docker.mjs";

const outDir = join(goldenDir, "out", "native");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const builds = readdirSync(join(goldenDir, "builds"))
  .filter((f) => f.endsWith(".xml"))
  .sort()
  .map((f) => `/repo/tests/golden/builds/${f}`);

dockerRun(IMAGES.reference, "/repo/vendor/pob2/src", [
  "luajit", "/repo/tools/ref/native-driver.lua",
  "/repo/packages/engine/lua/host.lua",
  "/repo/tests/golden/out/native",
  ...builds,
]);
