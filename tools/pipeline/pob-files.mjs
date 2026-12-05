// Lists the PoB2 files the engine needs at runtime (Lua sources, runtime libs, manifest).
// Images and the data-export tooling are left out.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pobRoot } from "./paths.mjs";

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const toPosix = (p) => p.split(sep).join("/");

export function listPobFiles(root = pobRoot) {
  const files = [];
  for (const full of walk(join(root, "src"))) {
    const rel = toPosix(relative(root, full));
    if (rel.startsWith("src/Export/")) continue;
    if (rel.endsWith(".lua")) files.push(rel);
  }
  for (const full of walk(join(root, "runtime", "lua"))) {
    const rel = toPosix(relative(root, full));
    if (rel.endsWith(".lua")) files.push(rel);
  }
  files.push("manifest.xml");
  return files.sort();
}

export function readPobFiles(root = pobRoot) {
  return listPobFiles(root).map((path) => ({ path, data: readFileSync(join(root, path)) }));
}
