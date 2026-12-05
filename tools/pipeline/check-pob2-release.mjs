import { appendFileSync, readFileSync } from "node:fs";

const releases = "https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest";
const response = await fetch(releases, {
  headers: { Accept: "application/vnd.github+json" },
  signal: AbortSignal.timeout(15_000),
});
if (!response.ok) throw new Error(`Could not check the PoB2 release (HTTP ${response.status}).`);
const { tag_name: latest } = await response.json();
const pinned = readFileSync(new URL("../../pob2.version", import.meta.url), "utf8").trim();

function parseTag(tag) {
  if (typeof tag !== "string" || !/^v[01]\.\d+\.\d+$/.test(tag)) throw new Error("Expected a stable PoE 2 release tag.");
  return tag.slice(1).split(".").map(Number);
}

const pinParts = parseTag(pinned);
const latestParts = parseTag(latest);
const different = latestParts.findIndex((part, index) => part !== pinParts[index]);
const newer = different !== -1 && latestParts[different] > pinParts[different];
const message = newer
  ? `PoB2 ${latest} is available. This checkout pins ${pinned}. Follow the guild release update checklist before deploying.`
  : `PoB2 pin ${pinned} is current against the latest stable release (${latest}).`;
console.log(message);
if (newer && process.env.GITHUB_ACTIONS === "true") console.log(`::warning title=PoB2 update available::${message}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `newer=${newer}\nlatest=${latest}\npinned=${pinned}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# PoB2 release check\n\n${message}\n`);
