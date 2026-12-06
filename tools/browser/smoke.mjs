// After a deploy: does the live site work? Loads it, opens a golden build, waits for Path of
// Building's ranked plan and checks the feedback endpoint answers. It never sends a report.
// If it fails, roll back first (docs/deploy.md), then fix on a branch.
//
//   SMOKE_URL=https://poe2.ritzcar.dev node tools/browser/smoke.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { goldenDir } from "../pipeline/paths.mjs";

const base = (process.env.SMOKE_URL ?? "https://poe2.ritzcar.dev").replace(/\/$/, "");
const code = deflateSync(readFileSync(join(goldenDir, "builds", "09-warrior-titan-molten-blast.xml"))).toString("base64url");

// The feedback Worker: a GET is refused with JSON, which proves the script is deployed.
const api = await fetch(`${base}/api/feedback`);
assert.equal(api.status, 405, `/api/feedback answered ${api.status}`);
assert.match(api.headers.get("content-type") ?? "", /application\/json/);
assert.match((await fetch(base + "/")).headers.get("content-security-policy") ?? "", /default-src 'self'/, "the CSP header is missing");

const browser = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/#/start");
  await page.getByRole("link", { name: "Guild test" }).waitFor({ timeout: 30000 });
  await page.getByRole("textbox", { name: "Open your character", exact: true }).fill(code);
  await page.getByRole("button", { name: "Open character", exact: true }).click();
  await page.getByRole("heading", { name: /How your character is doing/ }).waitFor({ timeout: 90000 });
  await page.evaluate(() => (location.hash = "/plan"));
  await page.getByText(/Path of Building measured \d+ changes/).waitFor({ timeout: 120000 });
  assert((await page.locator("article.step").count()) > 0, "the plan has no steps");
  await page.evaluate(() => (location.hash = "/gear"));
  await page.locator(".item-card-art").first().waitFor({ timeout: 30000 });
} finally {
  await browser.close();
}
assert.deepEqual(errors, [], `console errors: ${errors.join(" | ")}`);
console.log(`${base} is up: the engine ranked a plan, item pictures load and the feedback endpoint answers.`);
