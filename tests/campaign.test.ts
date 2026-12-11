import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Campaign } from "../src/data/wikiSnapshot.ts";
import { campaignGroups, campaignTotals, toggleCampaign } from "../src/tree/campaign.ts";

const campaign = JSON.parse(readFileSync("public/data/wiki/campaign.json", "utf8")) as Campaign;

test("the campaign list comes from the wiki with points and Spirit read", () => {
  assert.ok(campaign.bonuses.length >= 10);
  const crowbell = campaign.bonuses.find((b) => b.objective.includes("Crowbell"));
  assert.equal(crowbell?.points, 2);
  assert.equal(campaign.bonuses.find((b) => b.objective.includes("King in the Mists"))?.spirit, 30);
  assert.equal(new Set(campaign.bonuses.map((b) => b.id)).size, campaign.bonuses.length);
});

test("ticked bonuses add up, capped at 24 points", () => {
  const all = campaign.bonuses.map((b) => b.id);
  const t = campaignTotals(campaign.bonuses, all);
  assert.equal(t.taken, campaign.bonuses.length);
  assert.ok(t.points <= 24);
  assert.ok(t.spirit >= 60);
  assert.deepEqual(campaignTotals(campaign.bonuses, []), { taken: 0, points: 0, spirit: 0 });
});

test("toggling keeps the wiki's order and drops unknown ids", () => {
  const [a, b] = campaign.bonuses;
  let ticked = toggleCampaign(campaign.bonuses, ["gone"], b.id);
  ticked = toggleCampaign(campaign.bonuses, ticked, a.id);
  assert.deepEqual(ticked, [a.id, b.id]);
  assert.deepEqual(toggleCampaign(campaign.bonuses, ticked, a.id), [b.id]);
});

test("groups follow the acts, legacy kept apart", () => {
  const groups = campaignGroups(campaign.bonuses);
  assert.equal(groups[0].group, "Act 1");
  assert.ok(groups.every((g) => g.bonuses.every((b) => !!b.legacy === g.legacy)));
});
