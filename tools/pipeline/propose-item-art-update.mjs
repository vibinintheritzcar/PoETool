// Run by the "Check for new item pictures" workflow after `item-art.mjs` (D41). When RePoE has new or
// changed pictures for the items PoB2 knows, puts them on the item-art-update branch and asks the
// owner to merge with a pull request (or an issue when workflows can't open one). One branch is
// reused, so there's never more than one picture update waiting. Never merges, never deploys.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const run = (cmd, args) => String(execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) ?? "").trim();
const say = (message) => {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${message}\n`, { flag: "a" });
};
const branch = "item-art-update";

run("git", ["add", "-A", "apps/web/public/item-art"]);
const files = run("git", ["diff", "--cached", "--name-status", "--", "apps/web/public/item-art"]).split("\n").filter(Boolean);
if (!files.length) {
  say("Item pictures are up to date with RePoE.");
  process.exit(0);
}
const count = (status) => files.filter((f) => f.startsWith(status)).length;
const summary = `${count("A")} added, ${count("M")} changed, ${count("D")} removed`;

run("git", ["config", "user.name", "github-actions[bot]"]);
run("git", ["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
run("git", ["checkout", "-B", branch]);
run("git", ["commit", "-m", `Update item pictures from RePoE (${summary})`]);
// The branch belongs to this workflow: replace whatever update was waiting with the latest one.
run("git", ["push", "--force", "origin", branch]);

const body = `RePoE has new or changed pictures for items Path of Building knows: ${summary}.

Only files in \`apps/web/public/item-art/\` change (pictures and their name index). CI builds the site and posts a preview; check an item card or two on the gear page, then merge.

Opened by the item picture workflow (D41).`;

const open = run("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "url", "--jq", ".[0].url"]);
let message;
if (open) {
  message = `Updated ${open} (${summary}).`;
} else {
  try {
    message = `Opened ${run("gh", ["pr", "create", "--base", "main", "--head", branch, "--title", "Update item pictures from RePoE", "--body", body])} (${summary}).`;
  } catch (error) {
    const compare = `https://github.com/${process.env.GITHUB_REPOSITORY}/compare/main...${branch}?expand=1`;
    const issue = run("gh", [
      "issue",
      "create",
      "--title",
      "New item pictures: open the update pull request",
      "--body",
      `${body}\n\n**[Open the pull request](${compare})**`,
    ]);
    message = `Could not open a pull request (${String(error.stderr || error.message).trim()}); opened ${issue}.`;
  }
}
// Pull requests opened with the workflow token don't start other workflows, so run CI directly.
try {
  run("gh", ["workflow", "run", "ci.yml", "--ref", branch]);
} catch (error) {
  console.log(`Could not start CI (${String(error.stderr || error.message).trim()}).`);
}
say(message);
