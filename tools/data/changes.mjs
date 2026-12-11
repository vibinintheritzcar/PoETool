// Lists the files under public/data/ whose content changed since the last commit, ignoring the
// "built" date every data file carries. The data-update workflow uses it so a week with no new
// game data opens no pull request. Prints one path per line; exits 0 either way.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "buffer", maxBuffer: 1 << 30 });
const paths = git("status", "--porcelain", "-z", "--", "public/data")
  .toString()
  .split("\0")
  .filter(Boolean)
  .map((l) => l.slice(3));

/** A JSON file's content without its build date, else the raw bytes. */
function key(buf, path) {
  if (!path.endsWith(".json")) return buf.toString("base64");
  try {
    const j = JSON.parse(buf.toString("utf8"));
    if (j && typeof j === "object" && !Array.isArray(j)) delete j.built;
    return JSON.stringify(j);
  } catch {
    return buf.toString("base64");
  }
}

for (const p of paths) {
  let before;
  try {
    before = git("show", `HEAD:${p}`);
  } catch {
    console.log(p); // new file
    continue;
  }
  let after;
  try {
    after = readFileSync(p);
  } catch {
    console.log(p); // removed
    continue;
  }
  if (key(before, p) !== key(after, p)) console.log(p);
}
