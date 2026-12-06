// Fetches the pinned Path of Building PoE2 release into vendor/pob2.
// Usage: node tools/pipeline/fetch-pob2.mjs [tag]   (defaults to the tag in pob2.version)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { repoRoot, pobRoot } from "./paths.mjs";

const REPO_URL = "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git";
const pinnedTag = readFileSync(join(repoRoot, "pob2.version"), "utf8").trim();
const tag = process.argv[2] ?? pinnedTag;
const pinnedCommit = tag === pinnedTag ? readFileSync(join(repoRoot, "pob2.commit"), "utf8").trim() : undefined;

if (!/^v[01]\.\d+\.\d+$/.test(tag)) {
  // The PoE2 repo also carries PoE1 tags (v2.x) inherited from the fork; refuse them.
  // PoE 2 releases are v0.x.y, and v1.x.y once PoB2 follows the game to 1.0.
  throw new Error(`Refusing tag "${tag}": PoE 2 releases are tagged v0.x.y or v1.x.y`);
}

function verifyCommit() {
  if (!pinnedCommit) return;
  const actual = execFileSync("git", ["-C", pobRoot, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (actual !== pinnedCommit)
    throw new Error(`PoB2 ${tag} resolved to ${actual}. Expected ${pinnedCommit}. Review the release before updating the pin.`);
}

function currentTag() {
  try {
    return execFileSync("git", ["-C", pobRoot, "describe", "--tags", "--exact-match"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

if (existsSync(pobRoot) && currentTag() === tag) {
  verifyCommit();
  console.log(`vendor/pob2 already at ${tag}`);
} else {
  rmSync(pobRoot, { recursive: true, force: true });
  console.log(`Cloning PoB2 ${tag}...`);
  execFileSync("git", ["-c", "advice.detachedHead=false", "clone", "--quiet", "--depth", "1", "--branch", tag, REPO_URL, pobRoot], {
    stdio: "inherit",
  });
  verifyCommit();
  console.log(`vendor/pob2 now at ${tag}`);
}
