// Regression check for the new-player workflow on a phone-sized viewport.
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { goldenDir } from "../pipeline/paths.mjs";
import { join } from "node:path";

const base = (process.env.SWEEP_URL ?? "http://127.0.0.1:4173").replace(/\/$/, "");
const xml = readFileSync(join(goldenDir, "builds", "09-warrior-titan-molten-blast.xml"), "utf8");
const code = (document) => deflateSync(document).toString("base64url");
const browser = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {});
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(base + "/#/start");
  const tour = page.getByRole("region", { name: "Open your character", exact: true });
  assert.equal(await tour.count(), 0);
  await page.evaluate(() =>
    localStorage.setItem(
      "poetool.journey.v1",
      JSON.stringify({
        character: { kind: "example" },
        target: { kind: "example" },
        done: [],
      }),
    ),
  );
  await page.reload();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("poetool.journey.v1")).character), null);
  assert.equal(await page.getByRole("textbox", { name: "Open your character", exact: true }).inputValue(), "");
  // The example stays one click away for a player without a code, in a practice view that never saves.
  assert.equal(await page.getByRole("link", { name: "Try the example" }).getAttribute("href"), "?practice=1#/plan");
  await page.getByRole("button", { name: "Quick walkthrough", exact: true }).click();
  await tour.getByRole("button", { name: "Skip" }).click();
  await page.reload();
  assert.equal(await tour.count(), 0);
  await page.getByRole("textbox", { name: "Open your character", exact: true }).fill(code(xml));
  await page.getByRole("button", { name: "Open character", exact: true }).click();
  await page.getByRole("link", { name: "See my next upgrade" }).click();
  await page.getByText(/Path of Building measured \d+ changes/).waitFor({ timeout: 90000 });
  await page.getByRole("link", { name: /things to fix|See why on your character/ }).waitFor();
  // An urgent check-up finding never hides the best measured upgrade.
  await page.getByText(/^Then your best upgrade$/i).waitFor();
  const other = page.getByText(/^\d+ more upgrades? · ranked for /);
  await other.click();
  const both = page.getByRole("radio", { name: "Both", exact: true });
  await both.focus();
  await both.press("ArrowRight");
  assert(await page.getByRole("radio", { name: "More damage" }).isChecked());

  await page.goto(base + "/#/target");
  const targetInput = page.getByRole("textbox", { name: "Paste the target build's code" });
  const modified = xml.replace('<ConfigSet id="1">', '<ConfigSet id="1"><Input name="enemyFireResist" number="0"/>');
  assert.notEqual(xml, modified);
  await targetInput.fill(code(modified));
  await page.getByRole("button", { name: "Set as target" }).click();
  await page.getByText("Calculation settings differ", { exact: true }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Change target" }).click();
  await targetInput.fill("invalid");
  await page.getByRole("button", { name: "Set as target" }).click();
  await page.getByRole("alert").waitFor();
  assert(await page.getByRole("table", { name: "You compared with the target build" }).isVisible());
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Change target" }).click();
  const future = xml.replace(/(<Spec\b[^>]*\btreeVersion=")[^"]+/, "$1future");
  assert.notEqual(xml, future);
  await targetInput.fill(code(future));
  await page.getByRole("button", { name: "Set as target" }).click();
  await page.getByText(/uses a newer passive tree/).waitFor();
  assert(await page.getByRole("table", { name: "You compared with the target build" }).isVisible());
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  await page.getByText("Calculation settings differ", { exact: true }).waitFor({ timeout: 60000 });
  const saved = () => page.evaluate(() => localStorage.getItem("poetool.journey.v1"));
  const before = await saved();

  await page.route("**/engine/pob2.bundle.bin", (route) => route.abort());
  await page.reload();
  const retry = page.getByRole("button", { name: "Retry saved builds" });
  await retry.waitFor({ timeout: 60000 });
  assert.equal(await saved(), before);
  await page.unroute("**/engine/pob2.bundle.bin");
  await retry.click();
  await page.getByText("Calculation settings differ", { exact: true }).waitFor({ timeout: 60000 });

  await page.goto(base + "/#/settings");
  const practicePage = await context.newPage();
  await practicePage.goto(base + "/?practice=1#/plan");
  await practicePage.getByRole("heading", { name: "Your next steps" }).waitFor({ timeout: 60000 });
  assert.equal(await saved(), before);
  await practicePage.getByRole("link", { name: "Back to my build" }).click();
  // Home leads with the current character (D44).
  await practicePage.getByText("Your character", { exact: true }).waitFor({ timeout: 60000 });
  assert(await practicePage.getByRole("link", { name: /(Resume|Open) the planner/ }).isVisible());
  await practicePage.close();
  await page.getByRole("button", { name: "Replay walkthrough" }).click();
  await tour.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("region", { name: "Pick your next upgrade" }).getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Finish" }).click();
  assert.equal(await saved(), before);
  assert(await page.locator("body").evaluate((body) => body.scrollWidth <= window.innerWidth));

  await page.goto(base + "/#/profiles?refresh=1");
  await page.getByRole("textbox", { name: "Path of Building code" }).fill(code(modified));
  await page.getByRole("button", { name: "Open character", exact: true }).click();
  await page.getByText("Since your last refresh", { exact: true }).waitFor({ timeout: 60000 });
  await page.goto(base + "/#/profiles");
  await page.getByRole("textbox", { name: "Profile name" }).fill("Journey fixture");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Saved Journey fixture.", { exact: true }).waitFor();
  await page.getByText("Back up saved profiles", { exact: true }).click();
  const backup = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  await page.getByLabel("Restore backup").setInputFiles(await (await backup).path());
  await page.getByText("Restored 1 profile.", { exact: true }).waitFor();
  assert.equal(await page.getByText("Journey fixture", { exact: true }).count(), 2);
  console.log("Empty landing, walkthrough and practice isolation, goal keys, safe replacement, refresh and profile backup passed.");
} finally {
  await browser.close();
}
