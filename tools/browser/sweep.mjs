// The browser sweep (M4): opens every golden build in the built app, waits for Path of Building's
// ranking, visits every page, and fails on console errors, NaN/Infinity/undefined on screen, or a
// plan with no steps. Every third build also opens the next one as its target.
//
//   pnpm --filter @poetool/web build && pnpm --filter @poetool/web preview --port 4173 --strictPort
//   pnpm sweep                        (SWEEP_URL=http://127.0.0.1:4173, SWEEP_CHANNEL=msedge|chrome)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { goldenDir } from "../pipeline/paths.mjs";

const BASE = (process.env.SWEEP_URL ?? "http://127.0.0.1:4173").replace(/\/$/, "") + "/";
const ONLY = process.env.SWEEP_ONLY ? Number(process.env.SWEEP_ONLY) : Infinity;
const buildsDir = join(goldenDir, "builds");
const files = readdirSync(buildsDir)
  .filter((f) => f.endsWith(".xml"))
  .sort()
  .slice(0, ONLY);
const code = (file) => deflateSync(readFileSync(join(buildsDir, file))).toString("base64url");

// Text that means a number went wrong on its way to the screen.
const BAD_TEXT = /\bNaN\b|\bInfinity\b|\bundefined\b|\[object Object\]/;
const PAGES = ["character", "plan", "tree", "gear", "skills", "profiles", "ai"];

const browser = await chromium.launch({
  channel: process.env.SWEEP_CHANNEL,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.route("https://openrouter.ai/api/v1/models", (route) => route.fulfill({ json: { data: [] } }));
const problems = [];
let current = "boot";
page.on("console", (m) => {
  if (m.type() === "error") problems.push(`${current}: console error: ${m.text()}`);
});
page.on("response", (r) => {
  if (r.status() >= 400) problems.push(`${current}: ${r.status()} for ${r.url()}`);
});
page.on("pageerror", (e) => problems.push(`${current}: page error: ${e.message}`));

const go = async (route) => {
  await page.evaluate((r) => {
    location.hash = "/" + r;
  }, route);
  // The page has drawn when its main area has text (the tree page has no heading).
  await page.waitForFunction(() => (document.querySelector("main")?.textContent ?? "").trim().length > 0, null, { timeout: 15000 });
};

async function checkText(where) {
  const text = await page.locator("main").innerText();
  const bad = text.match(BAD_TEXT);
  if (bad) {
    const at = text.indexOf(bad[0]);
    problems.push(`${where}: "${bad[0]}" on screen: …${text.slice(Math.max(0, at - 60), at + 30).replace(/\s+/g, " ")}…`);
  }
}

async function paste(route, label, submit, heading, value) {
  await go(route);
  const change = page.getByRole("button", { name: "Change target" });
  if (route === "target" && (await change.isVisible())) await change.click();
  await page.getByRole("textbox", { name: label }).fill(value);
  await page.getByRole("button", { name: submit }).click();
  await page.getByRole("heading", { name: heading }).waitFor({ timeout: 60000 });
  if (route === "target") await page.getByRole("textbox", { name: label }).waitFor({ state: "hidden", timeout: 60000 });
}

await page.goto(BASE + "#/start");
const started = performance.now();
for (const [i, file] of files.entries()) {
  current = file.replace(/\.xml$/, "");
  const t = performance.now();
  try {
    // With a character open, Home shows it; "Open another build" has the paste box (D44).
    await paste(i === 0 ? "start" : "start?new=1", "Open your character", "Open character", /How your character is doing/, code(file));
    const withTarget = i % 3 === 0 && files[i + 1];
    if (withTarget) await paste("target", "Paste the target build's code", "Set as target", /How far you are from/, code(files[i + 1]));

    await go("plan");
    await page.getByText(/Path of Building measured \d+ changes/).waitFor({ timeout: 90000 });
    const steps = await page.locator("article.step").count();
    if (steps === 0) problems.push(`${current}: the plan has no steps`);

    for (const route of [...PAGES, ...(withTarget ? ["target"] : [])]) {
      await go(route);
      await checkText(`${current} #/${route}`);
    }
    console.log(`${current}: ${steps} steps${withTarget ? ", with a target" : ""} (${((performance.now() - t) / 1000).toFixed(1)} s)`);
  } catch (err) {
    const where = await page.evaluate(() => location.hash).catch(() => "?");
    problems.push(`${current} at ${where}: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
    console.log(`${current}: failed`);
  }
}
await browser.close();

console.log(`\nSwept ${files.length} builds in ${((performance.now() - started) / 1000).toFixed(0)} s.`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("No console errors, no NaN or Infinity on screen, and every plan has steps.");
