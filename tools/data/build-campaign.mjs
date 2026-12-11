// Builds public/data/wiki/campaign.json, the campaign's permanent character bonuses (passive and
// weapon set points, Spirit, resistances, choices), from the wiki snapshot's "List of quest
// rewards" page. `pnpm wiki` runs it after the snapshot, so a new patch's campaign arrives with
// the wiki. Each act heading becomes a group; sections the wiki files under "Legacy" are marked.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "public/data/wiki";
const PAGE = "List of quest rewards";
const index = JSON.parse(readFileSync(join(DIR, "index.json"), "utf8"));
const entry = index.pages.find((p) => p[0] === PAGE);
if (!entry) throw new Error(`The wiki snapshot has no "${PAGE}" page`);
const text = JSON.parse(readFileSync(join(DIR, "pages", `${entry[1]}.json`), "utf8"))[PAGE];

const bonuses = [];
let legacy = false;
let group = "";
let inRewards = false;
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
for (const raw of text.split("\n")) {
  const line = raw.trim();
  if (line.startsWith("## ")) {
    const h = line.slice(3).toLowerCase();
    inRewards = h.includes("quest reward") || h === "legacy";
    legacy = h === "legacy";
    continue;
  }
  if (line.startsWith("### ")) {
    group = line.slice(4).trim();
    continue;
  }
  if (!inRewards || !group || !line.includes(" | ")) continue;
  const [area, objective, ...rest] = line.split(" | ").map((c) => c.trim());
  const reward = rest.join(" | ");
  if (!reward || /^area$/i.test(area)) continue;
  const points = Number(reward.match(/\+?(\d+)\s+Weapon Set Passive Skill Points?/i)?.[1] ?? reward.match(/\+?(\d+)\s+Passive Skill Points?/i)?.[1] ?? 0);
  const spirit = Number(reward.match(/\+(\d+) to Spirit/i)?.[1] ?? 0);
  const choice = /\b(one of|choose|chose|choices|options)\b/i.test(reward);
  let id = slug(`${group} ${area} ${objective}`).slice(0, 80);
  while (bonuses.some((b) => b.id === id)) id += "-2";
  bonuses.push({ id, group, area, objective, reward, ...(points ? { points } : {}), ...(spirit ? { spirit } : {}), ...(choice ? { choice } : {}), ...(legacy ? { legacy } : {}) });
}
if (bonuses.length < 5) throw new Error(`Only ${bonuses.length} campaign bonuses read: has the page changed shape?`);
writeFileSync(join(DIR, "campaign.json"), JSON.stringify({ source: `${index.source}/wiki/${PAGE.replace(/ /g, "_")}`, license: index.license, built: index.built, bonuses }));
console.log(`Campaign bonuses: ${bonuses.length} (${bonuses.filter((b) => b.legacy).length} legacy), ${bonuses.reduce((n, b) => n + (b.points ?? 0), 0)} points.`);
