// Run by the "Check for a PoB2 release" workflow when PoB2 has a newer stable release.
// Puts the new tag in pob2.version on its own branch, runs CI on it, and asks the owner to merge:
// with a pull request when the repository lets workflows open one, otherwise with an issue that
// links to a ready-made pull request. Never merges, never deploys.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const { LATEST: latest, PINNED: pinned, GITHUB_REPOSITORY: repo } = process.env;
if (!/^v[01]\.\d+\.\d+$/.test(latest ?? "")) throw new Error(`Unexpected tag: ${latest}`);

// With stdout passed through (inherit), execFileSync returns null.
const run = (cmd, args, opts = {}) =>
  String(execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }) ?? "").trim();
const branch = `pob2-${latest}`;

if (run("git", ["ls-remote", "--heads", "origin", branch])) {
  console.log(`${branch} already exists, so the update was already proposed.`);
  process.exit(0);
}

const refs = run("git", [
  "ls-remote",
  "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git",
  `refs/tags/${latest}`,
  `refs/tags/${latest}^{}`,
]);
const lines = refs.split("\n");
const commit = (lines.find((line) => line.endsWith("^{}")) ?? lines[0])?.split("\t", 1)[0];
if (!/^[0-9a-f]{40}$/.test(commit ?? "")) throw new Error(`Could not resolve the commit for ${latest}.`);

run("git", ["config", "user.name", "github-actions[bot]"]);
run("git", ["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
run("git", ["checkout", "-b", branch]);
writeFileSync("pob2.version", `${latest}\n`);
writeFileSync("pob2.commit", `${commit}\n`);
// The new release's items get their pictures in the same pull request (D41). If RePoE can't be
// reached, the update still goes ahead; the daily picture check catches up later.
let pictures = "Item pictures: unchanged.";
try {
  run("node", ["tools/pipeline/fetch-pob2.mjs"], { stdio: ["ignore", "inherit", "inherit"] });
  run("node", ["tools/pipeline/item-art.mjs"], { stdio: ["ignore", "inherit", "inherit"] });
  run("git", ["add", "-A", "apps/web/public/item-art"]);
  const changed = run("git", ["diff", "--cached", "--name-only", "--", "apps/web/public/item-art"]).split("\n").filter(Boolean).length;
  if (changed) pictures = `Item pictures: ${changed} files updated from RePoE.`;
} catch (error) {
  pictures = `Item pictures: not updated (${String(error.stderr || error.message)
    .trim()
    .slice(0, 200)}). The daily picture check will retry.`;
  run("git", ["reset", "--quiet", "--", "apps/web/public/item-art"]);
  run("git", ["checkout", "--quiet", "--", "apps/web/public/item-art"]);
}
run("git", ["add", "pob2.version", "pob2.commit"]);
run("git", ["commit", "-m", `Update PoB2 to ${latest}`]);
run("git", ["push", "origin", branch]);

const releaseUrl = `https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/tag/${latest}`;
const body = `PoB2 [${latest}](${releaseUrl}) is out; POETool pins ${pinned}.

This branch updates the PoB2 tag and commit pins. CI rebuilds the engine, checks parity against native PoB2 and builds the site.
${pictures}

- **Parity passes:** merge, and the site deploys with the new PoB2.
- **A golden build no longer loads** (removed items or passives): run \`pnpm corpus:generate\` on this branch, commit, and let CI run again.
- **WebAssembly and native differ:** don't merge. It's a runtime bug (see docs/guild-release.md).

Opened by the PoB2 release workflow.`;

// Pull requests opened with the workflow token don't start other workflows, so run CI directly.
const startCi = () => {
  try {
    run("gh", ["workflow", "run", "ci.yml", "--ref", branch]);
  } catch (error) {
    console.log(`Could not start CI (${String(error.stderr || error.message).trim()}); opening the pull request will run it.`);
  }
};

let pr = "";
try {
  pr = run("gh", ["pr", "create", "--base", "main", "--head", branch, "--title", `Update PoB2 to ${latest}`, "--body", body]);
} catch (error) {
  console.log(`Could not open a pull request (${String(error.stderr || error.message).trim()}); opening an issue instead.`);
}
startCi();

let message;
if (pr) {
  message = `Opened ${pr}. CI is running on ${branch}.`;
} else {
  const compare = `https://github.com/${repo}/compare/main...${branch}?expand=1`;
  const issue = run("gh", [
    "issue",
    "create",
    "--title",
    `PoB2 ${latest} is out: open the update pull request`,
    "--body",
    `${body}\n\n**[Open the pull request](${compare})** (CI is already running on \`${branch}\`; opening the pull request also runs it with a preview link).\n\nTo let this workflow open the pull request itself next time: Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests".`,
  ]);
  message = `Opened ${issue}. CI is running on ${branch}.`;
}
console.log(message);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${message}\n`, { flag: "a" });
