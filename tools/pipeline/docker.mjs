// Runs a command in a pinned Docker image with the repo mounted at /repo.
import { execFileSync } from "node:child_process";
import { repoRoot, dockerPath } from "./paths.mjs";

export const IMAGES = {
  // PoB2's official test image: LuaJIT + luautf8, the reference runtime.
  reference: "ghcr.io/pathofbuildingcommunity/pathofbuilding-tests@sha256:171dc3da232b8c874882e4ae3b3aa4a6e130a6c9450a31904b312435a6bf5daf",
  emsdk: "emscripten/emsdk@sha256:90b757eb11fa9a0e3ce4d2d9f76d932a56018e4accc37b5a28b2783751e60eb7",
};

export function dockerRun(image, workdir, command, { inherit = true } = {}) {
  const args = ["run", "--rm", "-v", `${dockerPath(repoRoot)}:/repo`, "-w", workdir];
  if (process.platform === "linux" && process.getuid) {
    // Keep generated files owned by the current user on Linux hosts (CI).
    args.push("--user", `${process.getuid()}:${process.getgid()}`, "-e", "HOME=/tmp");
  }
  // Emscripten's port cache must be writable when not running as root.
  args.push("-e", "EM_CACHE=/repo/packages/engine/.cache/emcache");
  args.push(image, ...command);
  return execFileSync("docker", args, { stdio: inherit ? ["ignore", "inherit", "inherit"] : "pipe", encoding: "utf8" });
}
