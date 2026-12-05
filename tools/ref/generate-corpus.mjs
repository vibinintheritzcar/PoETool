// Regenerates the synthetic golden corpus (tests/golden/builds) on native LuaJIT.
// Only needed when the scenarios in gen-corpus.lua change or a PoB2 update breaks a build.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { goldenDir } from "../pipeline/paths.mjs";
import { dockerRun, IMAGES } from "../pipeline/docker.mjs";

mkdirSync(join(goldenDir, "builds"), { recursive: true });
dockerRun(IMAGES.reference, "/repo/vendor/pob2/src", [
  "luajit", "/repo/tools/ref/gen-corpus.lua",
  "/repo/packages/engine/lua/host.lua",
  "/repo/tests/golden/builds",
]);
