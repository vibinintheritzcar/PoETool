import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Vite doesn't complain about an unclosed rule: it nests everything after it. Catch that here.
test("every stylesheet's braces balance", () => {
  for (const file of ["src/styles.css", "src/ui/tooltip.css"]) {
    const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    let depth = 0;
    for (const c of css) {
      if (c === "{") depth++;
      if (c === "}") depth--;
      assert.ok(depth >= 0, `${file}: a } without a {`);
    }
    assert.equal(depth, 0, `${file}: a rule isn't closed`);
  }
});
