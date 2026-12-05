import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const files = ["tools/ref/compare.mjs", "tools/pipeline/paths.mjs", "packages/engine/src/parity.ts"];

function fixture(t, names = ["first", "second"]) {
  const root = mkdtempSync(join(tmpdir(), "poetool-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of files) {
    mkdirSync(join(root, file.slice(0, file.lastIndexOf("/"))), { recursive: true });
    copyFileSync(new URL(`../${file}`, import.meta.url), join(root, file));
  }
  const golden = join(root, "tests/golden");
  for (const dir of ["builds", "out/native", "out/wasm"]) mkdirSync(join(golden, dir), { recursive: true });
  for (const name of names) writeFileSync(join(golden, "builds", `${name}.xml`), "<PathOfBuilding2/>");
  return {
    write(runtime, name, value) {
      writeFileSync(join(golden, "out", runtime, `${name}.json`), JSON.stringify(value));
    },
    compare() {
      return spawnSync(process.execPath, [join(root, files[0])], { cwd: root, encoding: "utf8" });
    },
  };
}

test("an empty corpus or missing fixture output fails the parity gate", (t) => {
  const empty = fixture(t, []).compare();
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /no build fixtures/);

  const data = fixture(t);
  data.write("native", "first", { Life: 123 });
  data.write("wasm", "second", { Life: 123 });
  const incomplete = data.compare();
  assert.equal(incomplete.status, 1);
  assert.match(incomplete.stdout, /MISSING first: wasm/);
  assert.match(incomplete.stdout, /MISSING second: native/);
});

test("all current builds need nonempty outputs that agree", (t) => {
  const data = fixture(t, ["first"]);
  for (const runtime of ["native", "wasm"]) data.write(runtime, "first", {});
  assert.equal(data.compare().status, 1);
  for (const runtime of ["native", "wasm"]) data.write(runtime, "first", { Life: 123 });
  assert.equal(data.compare().status, 0);
  data.write("wasm", "stale", { Life: 123 });
  const stale = data.compare();
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /UNEXPECTED wasm output: stale.json/);
});
