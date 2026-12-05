import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const pobRoot = join(repoRoot, "vendor", "pob2");
export const engineDir = join(repoRoot, "packages", "engine");
export const goldenDir = join(repoRoot, "tests", "golden");

/** Converts a Windows path to the form Docker Desktop accepts for bind mounts. */
export function dockerPath(p) {
  return p.replace(/\\/g, "/");
}
