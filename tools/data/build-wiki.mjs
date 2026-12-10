// A weekly snapshot of the PoE2 wiki (https://www.poe2wiki.net, CC BY-NC-SA 3.0) for the AI to
// search and read, so the live site never calls the wiki. (The wiki's bot protection blocks
// requests from Cloudflare Workers and challenges browsers, so live lookups don't work.)
//
//   node tools/data/build-wiki.mjs        (or: pnpm wiki)
//
// Polite by design: one request at a time with a pause between, maxlag, a User-Agent that says
// who we are, and wikitext for 50 pages per request (about 150 requests, 5–8 minutes).
//
// Output in public/data/wiki/:
//   index.json         every article: title, shard, summary and key terms, for search
//   pages/<n>.json     article text, split into SHARDS files by a hash of the title
//   uniques.json       every unique item in the game, with its stats, from the wiki's data tables
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHARDS, shardOf, statLines, wikitextToText } from "./wikitext.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "public", "data", "wiki");
const API = "https://www.poe2wiki.net/api.php";
const HEADERS = { "User-Agent": "Exile Companion wiki snapshot (https://poe2.ritzcar.dev; weekly)" };
const PAUSE_MS = 2000;
const MIN_TEXT = 80;
const KEY_TERMS = 24;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;

async function api(params, attempt = 1) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params })}`;
  await sleep(PAUSE_MS);
  requests++;
  const res = await fetch(url, { headers: HEADERS });
  const type = res.headers.get("Content-Type") ?? "";
  if (res.ok && type.includes("json")) {
    const data = await res.json();
    if (data.error?.code === "maxlag" && attempt < 6) {
      await sleep(5000 * attempt);
      return api(params, attempt + 1);
    }
    if (data.error) throw new Error(`wiki: ${data.error.code} ${data.error.info}`);
    return data;
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    const wait = Number(res.headers.get("Retry-After")) * 1000 || 10000 * attempt;
    console.log(`  wiki said ${res.status}; waiting ${wait / 1000}s`);
    await sleep(wait);
    return api(params, attempt + 1);
  }
  throw new Error(`wiki answered ${res.status} ${type.split(";")[0]}${type.includes("html") ? " (a bot check? run this from a home connection)" : ""}`);
}

const STOP = new Set(
  "the and for are but not you all any can had her was one our out day get has him his how man new now old see two way who boy did its let put say she too use that with this from they will have been were what when your which their there them than then into more some these other only also each such like over very after where most made does just about would could should while those upon through between because before being under during against within without".split(
    " ",
  ),
);
const terms = (text) => text.toLowerCase().match(/[a-z][a-z'-]{2,}/g)?.filter((w) => !STOP.has(w)) ?? [];

// ---- 1. Every article title ----
console.log("Listing articles…");
const titles = [];
let apcontinue;
do {
  const data = await api({ action: "query", list: "allpages", apnamespace: "0", apfilterredir: "nonredirects", aplimit: "max", ...(apcontinue ? { apcontinue } : {}) });
  titles.push(...data.query.allpages.map((p) => p.title));
  apcontinue = data.continue?.apcontinue;
} while (apcontinue);
console.log(`  ${titles.length} articles`);

// ---- 2. Their wikitext, 50 at a time ----
const pages = [];
for (let i = 0; i < titles.length; i += 50) {
  const batch = titles.slice(i, i + 50);
  const data = await api({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", titles: batch.join("|") });
  for (const p of data.query.pages) {
    const wikitext = p.revisions?.[0]?.slots?.main?.content;
    if (!wikitext) continue;
    const text = wikitextToText(wikitext);
    if (text.replace(/^#.*$/gm, "").trim().length >= MIN_TEXT) pages.push({ title: p.title, text });
  }
  if ((i / 50) % 20 === 0) console.log(`  ${Math.min(i + 50, titles.length)}/${titles.length} read, ${pages.length} kept`);
}

// ---- 3. Uniques from the wiki's data tables ----
console.log("Reading unique items…");
const uniques = {};
let offset = 0;
for (;;) {
  const data = await api({
    action: "cargoquery",
    tables: "items",
    fields: "name,class,base_item,required_level,implicit_stat_text,explicit_stat_text,flavour_text",
    where: 'rarity_id="unique" AND is_in_game=1',
    order_by: "name",
    limit: "500",
    offset: String(offset),
  });
  const rows = data.cargoquery.map((r) => r.title);
  for (const r of rows) {
    if (!r.name || uniques[r.name]) continue;
    const lvl = Number(r["required level"]);
    uniques[r.name] = Object.fromEntries(
      Object.entries({
        base: r["base item"] || undefined,
        class: r.class || undefined,
        lvl: lvl > 1 ? lvl : undefined,
        implicits: statLines(r["implicit stat text"]),
        explicits: statLines(r["explicit stat text"]),
        flavour: statLines(r["flavour text"]),
      }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)),
    );
  }
  if (rows.length < 500) break;
  offset += 500;
}
console.log(`  ${Object.keys(uniques).length} uniques`);

// ---- 4. Search index: summary and key terms (tf-idf) per page ----
const df = new Map();
const tfs = pages.map((p) => {
  const tf = new Map();
  for (const w of terms(p.text)) tf.set(w, (tf.get(w) ?? 0) + 1);
  for (const w of tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  return tf;
});
const index = pages.map((p, i) => {
  const firstPara = p.text.split("\n").find((l) => l.trim() && !l.startsWith("#") && !l.includes(" | ")) ?? "";
  const summary = firstPara.length > 220 ? `${firstPara.slice(0, 217).replace(/\s+\S*$/, "")}…` : firstPara;
  const keys = [...tfs[i].entries()]
    .map(([w, n]) => [w, n * Math.log(pages.length / (df.get(w) ?? 1))])
    .sort((a, b) => b[1] - a[1])
    .slice(0, KEY_TERMS)
    .map(([w]) => w);
  return [p.title, shardOf(p.title), summary, keys.join(" ")];
});

// ---- 5. Write ----
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "pages"), { recursive: true });
const meta = { source: "https://www.poe2wiki.net", license: "CC BY-NC-SA 3.0", built: new Date().toISOString().slice(0, 10) };
const shards = Array.from({ length: SHARDS }, () => ({}));
for (const p of pages) shards[shardOf(p.title)][p.title] = p.text;
shards.forEach((s, n) => writeFileSync(join(OUT, "pages", `${n}.json`), JSON.stringify(s)));
writeFileSync(join(OUT, "index.json"), JSON.stringify({ ...meta, pages: index }));
writeFileSync(join(OUT, "uniques.json"), JSON.stringify({ ...meta, uniques }));
console.log(`Done: ${pages.length} pages, ${Object.keys(uniques).length} uniques, ${requests} requests.`);
