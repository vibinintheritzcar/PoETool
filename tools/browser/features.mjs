// Feature checks beside the sweep and the journey: the "Guild test" badge (D42), the no-account
// feedback form, item cards with pictures, the item checker (D44) and the Ask AI chat with follow-ups.
// OpenRouter and the feedback endpoint are stubbed, so it needs no key, sends nothing and costs nothing.
//
//   SWEEP_URL=http://127.0.0.1:4173 node tools/browser/features.mjs
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { goldenDir } from "../pipeline/paths.mjs";
import { chromium } from "playwright";

const base = (process.env.SWEEP_URL ?? "http://127.0.0.1:4173").replace(/\/$/, "");
const shots = process.env.FEATURES_SHOTS ?? "tests/golden/out/features";
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE } : {});
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
const problems = [];
let where = "boot";
page.on("console", (m) => m.type() === "error" && problems.push(`${where}: console error: ${m.text()}`));
page.on("pageerror", (e) => problems.push(`${where}: page error: ${e.message}`));
page.on("response", (r) => r.status() >= 400 && problems.push(`${where}: ${r.status()} for ${r.url()}`));

const step = async (name, fn) => {
  where = name;
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    problems.push(`${name}: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
    console.log(`FAIL ${name}`);
    await page.screenshot({ path: `${shots}/${name.replace(/\W+/g, "-")}-fail.png` }).catch(() => {});
  }
};

// OpenRouter: one free model, and answers in the shape the chat asks for.
const chats = [];
await page.route("https://openrouter.ai/api/v1/models", (route) =>
  route.fulfill({ json: { data: [{ id: "test/free-model:free", name: "Test free model", pricing: { prompt: "0", completion: "0" } }] } }),
);
await page.route("https://openrouter.ai/api/v1/chat/completions", async (route) => {
  const body = JSON.parse(route.request().postData() ?? "{}");
  chats.push(body);
  const answer =
    chats.length === 1
      ? {
          topic: "general",
          answer: "Farm white maps with breach first, then move up once your resistances are capped.",
          order: [],
          steps: [],
        }
      : { topic: "build", answer: "Fix the helmet's cold resistance first; it is the cheapest gain.", order: [], steps: [] };
  await route.fulfill({ json: { model: body.model, choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: "stop" }] } });
});

// The feedback endpoint: the first report is filed, the second finds the form unavailable.
const reports = [];
await page.route(`${base}/api/feedback`, async (route) => {
  reports.push(JSON.parse(route.request().postData() ?? "{}"));
  if (reports.length === 1) await route.fulfill({ json: { ok: true, url: "https://github.com/example/issues/1" } });
  else await route.fulfill({ status: 503, json: { error: "not-configured" } });
});

await step("badge", async () => {
  await page.goto(base + "/#/start");
  const badge = page.getByRole("link", { name: "Guild test" });
  await badge.waitFor();
  await badge.click();
  await page.getByRole("heading", { name: "Send feedback" }).waitFor();
  assert.equal(await page.getByText(/Discord/).count(), 0, "Discord is still mentioned");
});

await step("feedback form", async () => {
  await page.goto(base + "/#/feedback?from=gear");
  await page.getByRole("radio", { name: "A number looks wrong" }).check();
  const box = page.getByRole("textbox", { name: "What happened, and what did you expect?" });
  await page.getByRole("button", { name: "Send report" }).click();
  await page.getByText(/at least a sentence/).waitFor();
  assert.equal(reports.length, 0, "a too-short report was sent");
  await box.fill("My fire resistance shows 75% here but 68% in game.");
  await page.getByRole("button", { name: "Send report" }).click();
  await page.getByText("Thanks, it's sent.").waitFor();
  assert.equal(reports[0].kind, "wrong-number");
  assert.equal(reports[0].page, "Gear");
  assert.match(reports[0].version, /^POETool .+, Path of Building /);
  assert.equal(reports[0].website, "");
  await page.screenshot({ path: `${shots}/feedback-sent.png` });

  await page.getByRole("button", { name: "Send another" }).click();
  await box.fill("Second report, to see the form fail politely.");
  await page.getByRole("button", { name: "Send report" }).click();
  await page.getByText(/isn't working right now/).waitFor();
  assert.equal(await box.inputValue(), "Second report, to see the form fail politely.", "the text was lost");
});
// The stubbed 503 above is expected; don't count it as a problem.
for (let i = problems.length - 1; i >= 0; i--) if (/503 for .*\/api\/feedback|status of 503/.test(problems[i])) problems.splice(i, 1);

await step("item cards", async () => {
  await page.goto(base + "/?practice=1#/gear");
  await page.locator(".item-card").first().waitFor({ timeout: 90000 });
  await page.locator(".item-card-art").first().waitFor({ timeout: 30000 });
  // Pictures load lazily, so bring each into view and give it time to arrive before judging it.
  const pictures = page.locator(".item-card-art");
  const total = await pictures.count();
  const missing = [];
  for (let i = 0; i < total; i++) {
    const img = pictures.nth(i);
    await img.scrollIntoViewIfNeeded();
    const ok = await img.evaluate((el) =>
      el.complete && el.naturalWidth > 0
        ? true
        : new Promise((done) => {
            el.addEventListener("load", () => done(el.naturalWidth > 0), { once: true });
            el.addEventListener("error", () => done(false), { once: true });
            setTimeout(() => done(el.complete && el.naturalWidth > 0), 15000);
          }),
    );
    if (!ok) missing.push(await img.getAttribute("src"));
  }
  assert(total > 0 && missing.length === 0, `${missing.length} of ${total} pictures didn't load: ${missing.join(", ")}`);
  await page.screenshot({ path: `${shots}/gear.png` });
});

await step("item checker", async () => {
  const code = deflateSync(readFileSync(join(goldenDir, "builds", "09-warrior-titan-molten-blast.xml"))).toString("base64url");
  await page.goto(base + "/#/start");
  await page.getByRole("textbox", { name: "Open your character", exact: true }).fill(code);
  await page.getByRole("button", { name: "Open character", exact: true }).click();
  await page.getByRole("heading", { name: /How your character is doing/ }).waitFor({ timeout: 90000 });
  await page.goto(base + "/#/items");
  const box = page.getByRole("textbox", { name: "The item, copied from the game" });
  await box.fill("not an item");
  await page.getByRole("button", { name: "Check item" }).click();
  await page.getByText(/couldn't read that as an item/).waitFor({ timeout: 60000 });
  // A ring as the game copies it: it fits both ring slots, and one line is made up.
  await box.fill(
    [
      "Item Class: Rings",
      "Rarity: Rare",
      "Doom Loop",
      "Lazuli Ring",
      "--------",
      "Requires: Level 20",
      "--------",
      "Item Level: 50",
      "--------",
      "+20 to maximum Mana (implicit)",
      "--------",
      "+40 to maximum Life",
      "+30% to Lightning Resistance",
      "Some line nobody knows",
    ].join("\n"),
  );
  await page.getByRole("button", { name: "Check item" }).click();
  await page.locator("#verdict").waitFor({ timeout: 60000 });
  assert.equal(await page.getByText(/^In place of your Ring [12]$/).count(), 2, "the ring wasn't measured in both ring slots");
  await page.getByText(/doesn't understand this line/).waitFor();
  await page.locator(".itemcheck-result .item-card").waitFor({ timeout: 30000 });
  // The pasted item gets its picture too (it arrives a moment after the card).
  await page.waitForFunction(
    () => {
      const img = document.querySelector(".itemcheck-result .item-card-art");
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    },
    null,
    { timeout: 30000 },
  );
  await page.screenshot({ path: `${shots}/item-checker.png`, fullPage: true });
});

// Runs after the item checker, with the same character open.
await step("map check", async () => {
  await page.getByRole("link", { name: "Map check" }).first().click();
  const box = page.getByRole("textbox", { name: "The waystone, copied from the game" });
  await box.fill("Item Class: Rings\nRarity: Rare\nDoom Loop\nLazuli Ring");
  await page.getByRole("button", { name: "Check waystone" }).click();
  await page.getByText(/not a waystone/).waitFor({ timeout: 60000 });
  await box.fill(
    [
      "Item Class: Waystones",
      "Rarity: Rare",
      "Grim Haven",
      "Waystone (Tier 15)",
      "--------",
      "Waystone Tier: 15",
      "--------",
      "Item Level: 79",
      "--------",
      "Monsters deal 30% of Damage as Extra Cold",
      "-10% maximum Player Resistances",
      "Players are periodically Cursed with Elemental Weakness",
      "+30% Monster Elemental Resistances",
      "40% more Monster Life",
      "Area has patches of Ignited Ground",
      "25% increased Quantity of Waystones found in Map",
      "Some line nobody knows",
    ].join("\n"),
  );
  await page.getByRole("button", { name: "Check waystone" }).click();
  await page.locator("#verdict").waitFor({ timeout: 60000 });
  await page.getByText("Grim Haven, tier 15").waitFor();
  await page.getByText("All the measured mods together").waitFor();
  // Each measured mod gets its own plate; the curse comes with its caveat.
  assert.equal(await page.locator(".itemcheck-slot").count(), 5, "expected the total plus four measured mods");
  await page.getByText(/counts a map's curse at its lowest level/).waitFor();
  await page.getByText(/about 40% longer to kill/).waitFor();
  await page.getByText(/doesn't know this line yet/).waitFor();
  await page.screenshot({ path: `${shots}/map-check.png`, fullPage: true });
});

// Same character: the helmet it wears, then a pasted ring, then a unique (refused).
await step("crafting helper", async () => {
  await page.getByRole("link", { name: "Items" }).or(page.getByRole("button", { name: "Items" })).first().click();
  await page.getByRole("link", { name: "Crafting helper" }).first().click();
  const source = page.getByRole("combobox", { name: "Item to craft on" });
  await source.selectOption("Helmet");
  await page.getByRole("button", { name: "Show what it could gain" }).click();
  await page.getByRole("heading", { name: /^Prefixes: \d of 3 used$/ }).waitFor({ timeout: 60000 });
  await page.getByRole("heading", { name: /^Suffixes: \d of 3 used$/ }).waitFor();
  assert((await page.locator(".craft-side .itemcheck-slot").count()) > 0, "no helpful modifiers were listed for the helmet");
  await page.getByText(/doesn't include the game's odds/).waitFor();

  await source.selectOption("paste");
  const box = page.getByRole("textbox", { name: "The item, copied from the game" });
  await box.fill("Item Class: Rings\nRarity: Unique\nBlackheart\nIron Ring\n--------\nItem Level: 75\n");
  await page.getByRole("button", { name: "Show what it could gain" }).click();
  await page.getByText(/is unique, so it can't gain new modifiers/).waitFor({ timeout: 60000 });
  await box.fill(
    "Item Class: Rings\nRarity: Rare\nDoom Loop\nLazuli Ring\n--------\nItem Level: 75\n--------\n+20 to maximum Mana (implicit)\n--------\n+40 to maximum Life\n+30% to Lightning Resistance\n",
  );
  await page.getByRole("button", { name: "Show what it could gain" }).click();
  await page.getByRole("heading", { name: "Prefixes: 1 of 3 used" }).waitFor({ timeout: 60000 });
  await page.getByRole("heading", { name: "Suffixes: 1 of 3 used" }).waitFor();
  await page.getByText(/Measured in place of your Ring 1/).waitFor();
  await page.screenshot({ path: `${shots}/crafting.png`, fullPage: true });
});

await step("ai optional", async () => {
  await page.goto(base + "/#/ai");
  await page
    .getByText(/AI is optional/)
    .first()
    .waitFor();
});

await step("ask ai chat", async () => {
  await page.addInitScript(() => sessionStorage.setItem("poetool.ai.key", "sk-or-v1-test"));
  await page.goto(base + "/?practice=1#/gear");
  await page.locator(".item-card").first().waitFor({ timeout: 90000 });
  const open = page.locator("#chat");
  if (!(await open.isVisible())) await page.getByRole("button", { name: "Ask AI" }).click();
  const quick = page.locator(".chat-quick .btn").first();
  await quick.waitFor({ timeout: 90000 });
  await page.waitForFunction(() => !document.querySelector(".chat-quick .btn")?.hasAttribute("disabled"), null, { timeout: 90000 });
  await quick.click();
  await page.locator(".chat-a .ask-answer").first().waitFor({ timeout: 60000 });
  await page.fill("#chat-question", "And what about my helmet?");
  await page.keyboard.press("Enter");
  await page.locator(".chat-a .ask-answer").nth(1).waitFor({ timeout: 60000 });
  assert.equal(chats.length, 2);
  assert(chats[1].messages.at(-1).content.includes("## Earlier in this conversation"), "the follow-up didn't send the earlier turn");
  await page.screenshot({ path: `${shots}/chat.png` });
});

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nAll feature checks passed. Screenshots in ${shots}.`);
